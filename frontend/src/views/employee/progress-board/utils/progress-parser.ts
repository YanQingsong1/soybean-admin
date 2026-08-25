// 进度文本解析工具：将保存的进度文本解析为结构化的【中心->分类->条目】形式
// 支持两种输入风格：
//   A. 分组形式：【郑州中心】\n汰换：xxx\n晋升：yyy\n\n【新乡中心】\n面谈：zzz
//   B. 扁平形式：汰换：邓永飞，刘家鑫 晋升：张伟迪，刘通 面谈：闫纪豪 ...

export const CATEGORY_LIST = ['汰换', '离职', '降职调岗', '晋升', '转岗', '面谈', '考察中', '推荐选拔'] as const;
export type CategoryName = (typeof CATEGORY_LIST)[number];

export interface ParsedCategory {
  category: CategoryName;
  rawValue: string; // "张三9月1日，李四"
  items: string[]; // ["张三9月1日", "李四"]
}

export interface ParsedCenter {
  centerLabel: string; // 原文【】里的标签，如 "郑州转运中心"
  centerKey: string | null; // 映射后的中心key："郑州"/"漯河"/"新乡"/"商丘" | null(省区)
  categories: ParsedCategory[];
}

/** 把"汰换：xxx"格式的单一行解析成 category + items */
export function parseCategoryLine(line: string): ParsedCategory | null {
  if (!line) return null;
  for (const cat of CATEGORY_LIST) {
    const prefix1 = `${cat}：`;
    const prefix2 = `${cat}:`;
    if (line.startsWith(prefix1)) {
      const rest = line.slice(prefix1.length);
      return buildCategory(cat, rest);
    }
    if (line.startsWith(prefix2)) {
      const rest = line.slice(prefix2.length);
      return buildCategory(cat, rest);
    }
  }
  return null;
}

function buildCategory(cat: CategoryName, rest: string): ParsedCategory {
  const rawValue = rest.trim();
  const items = rawValue
    ? rawValue
        .split(/[，,、]/g)
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
  return { category: cat, rawValue, items };
}

/** 模糊匹配中心key */
const CENTER_PATTERNS: Array<{ pattern: RegExp; center: string | null }> = [
  { pattern: /郑州/, center: '郑州' },
  { pattern: /漯河/, center: '漯河' },
  { pattern: /新乡/, center: '新乡' },
  { pattern: /商丘/, center: '商丘' },
  { pattern: /省区|河南(?!郑州|漯河|新乡|商丘)/, center: null },
];

export function resolveCenterKey(label: string): string | null {
  if (!label) return null;
  for (const { pattern, center } of CENTER_PATTERNS) {
    if (pattern.test(label)) return center;
  }
  // 没匹配到的默认走省区
  return null;
}

/**
 * 主解析入口：返回按中心分组的结构化数据
 * 若是扁平文本（无【】标签），则整段视为「省区」分组
 * 若某行不是分类前缀（如中心名），且为【xxx】格式标题也会正确分组；
 * 其它无分类前缀的普通文本，会放入该中心下一个名为"其他"的 bucket（可选：此处忽略）
 */
export function parseProgressText(text: string): ParsedCenter[] {
  const lines = (text ?? '').replace(/\r/g, '').split('\n');
  const centers: ParsedCenter[] = [];
  let current: ParsedCenter | null = null;

  const ensureCurrent = (label: string, key: string | null) => {
    if (!current || current.centerLabel !== label) {
      // 同 centerKey 合并到已有
      const found = centers.find(
        (c) => (c.centerKey === null ? key === null : c.centerKey === key),
      );
      if (found) {
        current = found;
      } else {
        current = { centerLabel: label, centerKey: key, categories: [] };
        centers.push(current);
      }
    }
    return current;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const headerMatch = line.match(/^【([^】]+)】$/);
    if (headerMatch) {
      const label = headerMatch[1];
      const key = resolveCenterKey(label);
      ensureCurrent(label, key);
      continue;
    }

    const parsed = parseCategoryLine(line);
    if (parsed) {
      if (!current) {
        current = { centerLabel: '省区', centerKey: null, categories: [] };
        centers.push(current);
      }
      // 同分类合并（多行合并，如重复的"晋升：xxx"）
      const exist = current.categories.find((c) => c.category === parsed.category);
      if (exist) {
        const merged = [...exist.items, ...parsed.items];
        exist.items = merged;
        exist.rawValue = merged.join('，');
      } else {
        current.categories.push(parsed);
      }
    }
    // 非分类行、非标题行：忽略
  }

  // 若完全没解析到，返回一个空的省区
  if (centers.length === 0) {
    return [{ centerLabel: '省区', centerKey: null, categories: [] }];
  }

  return centers;
}

/**
 * Diff：对比 newText vs oldText，给出"哪些条目是新增/变更的"信息
 * 返回值：对于newText中每个中心、每个分类，给出每个 item 的 isChanged 标记
 */
export interface DiffItem {
  text: string;
  isChanged: boolean;
}

export interface DiffCategory extends ParsedCategory {
  diffItems: DiffItem[];
}

export interface DiffCenter extends ParsedCenter {
  categories: DiffCategory[];
  categoryChanged: boolean; // 该分类整行是否是新增（old中完全不存在该分类行）
}

export function diffProgress(newText: string, oldText: string): DiffCenter[] {
  const newParsed = parseProgressText(newText);
  const oldParsed = parseProgressText(oldText || '');

  const findOldCenter = (key: string | null) =>
    oldParsed.find((c) => (c.centerKey === null ? key === null : c.centerKey === key));

  return newParsed.map((nc): DiffCenter => {
    const oc = findOldCenter(nc.centerKey);

    const diffCats: DiffCategory[] = nc.categories.map((cat): DiffCategory => {
      const oldCat = oc?.categories.find((c) => c.category === cat.category);
      const categoryChanged = !oldCat; // 整行新增
      const oldSet = new Set(oldCat?.items || []);
      const diffItems: DiffItem[] = cat.items.map((t) => ({
        text: t,
        isChanged: !oldSet.has(t),
      }));
      return { ...cat, diffItems };
    });

    return {
      ...nc,
      categories: diffCats,
      categoryChanged: false,
    };
  });
}

/** 分类对应的 Naive UI tag color & 背景色 */
export const CATEGORY_STYLES: Record<
  CategoryName,
  { tagType: 'default' | 'error' | 'info' | 'success' | 'warning'; label: string }
> = {
  汰换: { tagType: 'error', label: '汰换' },
  离职: { tagType: 'default', label: '离职' },
  降职调岗: { tagType: 'warning', label: '降职调岗' },
  晋升: { tagType: 'success', label: '晋升' },
  转岗: { tagType: 'info', label: '转岗' },
  面谈: { tagType: 'info', label: '面谈' },
  考察中: { tagType: 'warning', label: '考察中' },
  推荐选拔: { tagType: 'info', label: '推荐选拔' },
};
