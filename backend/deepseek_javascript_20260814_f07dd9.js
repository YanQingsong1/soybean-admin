// 从WPS同步 - 绩效格式修正版
var TAB_TO_SHEET = { '主管': 'M岗-盘点', '组长': '操作组长-盘点', '四化人才': 'PT岗-盘点' };
var WPS_TO_SYS = { '在职评估': 'reviewStatus', '处理日期': 'expectedDate', '备注': 'remarks' };
var MAX_ROWS = 500;

// 绩效列配置（按tab分别指定，1基列号）
// 主管：O-R（第15-18列）
// 四化人才：O-R（第15-18列）—— 与M岗表头一致
var PERF_COLS = {
  '主管': { start: 15, end: 18 },
  '四化人才': { start: 15, end: 18 }
};

function listAllSheets() {
  var wb = Application.ActiveWorkbook;
  var sheets = wb.Sheets;
  var names = [];
  for (var i = 1; i <= sheets.Count; i++) names.push(sheets.Item(i).Name);
  return names;
}

function findSheet(name) {
  var wb = Application.ActiveWorkbook;
  var sheets = wb.Sheets;
  for (var i = 1; i <= sheets.Count; i++) {
    if (sheets.Item(i).Name === name) return sheets.Item(i);
  }
  for (var j = 1; j <= sheets.Count; j++) {
    var sn = String(sheets.Item(j).Name);
    if (sn.indexOf(name) >= 0 || name.indexOf(sn) >= 0) return sheets.Item(j);
  }
  return null;
}

function colToLetter(col) {
  var result = '';
  while (col > 0) {
    var mod = (col - 1) % 26;
    result = String.fromCharCode(65 + mod) + result;
    col = Math.floor((col - 1) / 26);
  }
  return result;
}

function findHeaderCol(headers, name) {
  // 先精确匹配
  for (var i = 0; i < headers.length; i++) {
    var h = String(headers[i] || '');
    if (h === name) return i;
  }
  // 再模糊匹配，但要求唯一
  var matches = [];
  for (var j = 0; j < headers.length; j++) {
    var hj = String(headers[j] || '');
    if (hj.indexOf(name) >= 0 && name.length >= 2) {
      matches.push(j);
    }
  }
  if (matches.length === 1) return matches[0];
  return -1;
}

function getCellText(cell) {
  try {
    var v = cell.Value2;
    if (v === null || v === undefined) v = cell.Value;
    if (v === null || v === undefined) return '';
    return String(v).trim();
  } catch (e) { return ''; }
}

function readColumn(sheet, colNum, maxRows) {
  var colLetter = colToLetter(colNum);
  var rangeStr = colLetter + '2:' + colLetter + (maxRows + 1);
  try {
    var values = sheet.Range(rangeStr).Value2;
    if (!values) return [];
    var result = [];
    if (Array.isArray(values)) {
      if (Array.isArray(values[0])) {
        for (var i = 0; i < values.length; i++) {
          var raw = values[i][0];
          result.push(raw == null ? '' : String(raw).trim());
        }
      } else {
        for (var j = 0; j < values.length; j++) {
          var raw2 = values[j];
          result.push(raw2 == null ? '' : String(raw2).trim());
        }
      }
    } else {
      result.push(values == null ? '' : String(values).trim());
    }
    return result;
  } catch (e) {
    console.log('  读取列' + colLetter + '失败: ' + e.message);
    return [];
  }
}

function main() {
  var allSheetNames = listAllSheets();
  console.log('所有Sheet: ' + JSON.stringify(allSheetNames));

  var sheetsOut = [];
  var totalRows = 0;

  for (var tab in TAB_TO_SHEET) {
    var sheetName = TAB_TO_SHEET[tab];
    var sheet = findSheet(sheetName);
    if (!sheet) {
      sheetsOut.push({ tab: tab, sheet: sheetName, rows: [], skipped: 'sheet not found' });
      continue;
    }
    console.log('处理Sheet: ' + sheet.Name);

    // 读表头
    var headerRange = sheet.Range('A1:AD1').Value2;
    var headers = [];
    if (headerRange && Array.isArray(headerRange)) {
      var headerArr = Array.isArray(headerRange[0]) ? headerRange[0] : headerRange;
      for (var h = 0; h < headerArr.length; h++) headers.push(headerArr[h]);
    }
    console.log('  表头数量: ' + headers.length);

    // 找工号列
    var empColIdx = findHeaderCol(headers, '工号');
    if (empColIdx < 0) {
      sheetsOut.push({ tab: tab, sheet: sheetName, rows: [], skipped: 'missing 工号列' });
      continue;
    }
    var empCol = empColIdx + 1;
    console.log('  工号列: 第' + empCol + '列');

    // 找其他关键列
    var keyCols = {};
    for (var fk in WPS_TO_SYS) {
      var idx = findHeaderCol(headers, fk);
      if (idx >= 0) keyCols[idx] = fk;
    }
    console.log('  关键列: ' + JSON.stringify(keyCols));

    // 读工号列
    var empValues = readColumn(sheet, empCol, MAX_ROWS);
    console.log('  工号列读取: ' + empValues.length + ' 行');

    // 找最后数据行
    var lastDataRow = 0;
    var consecutiveEmpty = 0;
    for (var ei = 0; ei < empValues.length; ei++) {
      if (empValues[ei]) {
        lastDataRow = ei;
        consecutiveEmpty = 0;
      } else {
        consecutiveEmpty++;
        if (consecutiveEmpty >= 3) break;
      }
    }
    console.log('  最后数据行: ' + (lastDataRow + 2));

    if (lastDataRow === 0 && !empValues[0]) {
      sheetsOut.push({ tab: tab, sheet: sheetName, rows: [], skipped: 'no data' });
      continue;
    }

    // 读其他关键列
    var colData = {};
    for (var colIdx in keyCols) {
      var fieldName = keyCols[colIdx];
      colData[fieldName] = readColumn(sheet, Number(colIdx) + 1, MAX_ROWS);
    }

    // 读取绩效列（根据tab配置）
    var perfColsData = [];
    var perfConf = PERF_COLS[tab];  // 检查当前tab是否需要绩效及列范围
    if (perfConf) {
      console.log('  绩效列范围: 第' + perfConf.start + '列 到 第' + perfConf.end + '列');
      for (var pc = perfConf.start; pc <= perfConf.end; pc++) {
        perfColsData.push(readColumn(sheet, pc, MAX_ROWS));
      }
      console.log('  绩效列已读取: ' + perfColsData.length + '列');
    } else {
      console.log('  当前tab无需绩效列');
    }

    // 组装输出
    var outRows = [];
    for (var r = 0; r <= lastDataRow; r++) {
      var empId = empValues[r];
      if (!empId) continue;

      var rowOut = { employeeId: empId };
      for (var fk2 in WPS_TO_SYS) {
        if (colData[fk2] && r < colData[fk2].length) {
          rowOut[WPS_TO_SYS[fk2]] = colData[fk2][r];
        }
      }

      // 绩效：空格分隔的等级字符串，空值用 '-' 占位保证列对齐
      if (perfConf) {
        var perfParts = [];
        for (var pdi = 0; pdi < perfColsData.length; pdi++) {
          if (r < perfColsData[pdi].length) {
            var v = perfColsData[pdi][r];
            perfParts.push(v ? v : '-');
          } else {
            perfParts.push('-');
          }
        }
        rowOut.performanceText = perfParts.join(' ');
      } else {
        rowOut.performanceText = '';
      }

      outRows.push(rowOut);
    }

    console.log('  有效数据行: ' + outRows.length);
    if (outRows.length > 0) console.log('  首行: ' + JSON.stringify(outRows[0]));
    sheetsOut.push({ tab: tab, sheet: sheetName, rows: outRows });
    totalRows += outRows.length;
  }

  var output = { direction: 'fromWps', sheets: sheetsOut, summary: { rowsRead: totalRows }, allSheets: allSheetNames };
  console.log(JSON.stringify(output));
  return JSON.stringify(output);
}

return main();
