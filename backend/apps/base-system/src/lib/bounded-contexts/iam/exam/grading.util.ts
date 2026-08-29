/**
 * 客观题自动判分工具
 * 仅支持: mcq 单选 / multi 多选 / truefalse 判断 / fill 填空 / matching 匹配
 * 规则: 全对得满分, 否则 0 分
 */

export interface GradeResult {
  isCorrect: boolean;
  score: number;
}

/** 比较两个答案数组是否无序相等 */
function arrayEqualIgnoreOrder(a: any[], b: any[]): boolean {
  if (!Array.isArray(a) || !Array.isArray(b)) return false;
  if (a.length !== b.length) return false;
  const sa = [...a].map((x) => String(x).trim().toLowerCase());
  const sb = [...b].map((x) => String(x).trim().toLowerCase());
  sa.sort();
  sb.sort();
  return sa.every((v, i) => v === sb[i]);
}

/** 填空题: 逐空比较(顺序敏感, 去空格, 忽略大小写) */
function fillEqual(standard: string[], user: string[]): boolean {
  if (!Array.isArray(standard) || !Array.isArray(user)) return false;
  if (standard.length !== user.length) return false;
  return standard.every(
    (s, i) =>
      String(s).trim().toLowerCase() === String(user[i] ?? '').trim().toLowerCase(),
  );
}

export function gradeQuestion(
  type: string,
  standardAnswer: any,
  userAnswer: any,
  fullScore: number,
): GradeResult {
  let isCorrect = false;
  try {
    switch (type) {
      case 'mcq':
      case 'multi':
        // 标准答案与学员答案均为选项 id 数组, 无序相等
        isCorrect = arrayEqualIgnoreOrder(
          Array.isArray(standardAnswer) ? standardAnswer : [standardAnswer],
          Array.isArray(userAnswer) ? userAnswer : [userAnswer],
        );
        break;
      case 'truefalse':
        isCorrect =
          String(standardAnswer).trim().toLowerCase() ===
          String(userAnswer).trim().toLowerCase();
        break;
      case 'fill':
        isCorrect = fillEqual(
          Array.isArray(standardAnswer) ? standardAnswer : [standardAnswer],
          Array.isArray(userAnswer) ? userAnswer : [userAnswer],
        );
        break;
      case 'matching':
        // 形如 ['A-1','B-2'], 无序相等
        isCorrect = arrayEqualIgnoreOrder(
          Array.isArray(standardAnswer) ? standardAnswer : [standardAnswer],
          Array.isArray(userAnswer) ? userAnswer : [userAnswer],
        );
        break;
      default:
        isCorrect = false;
    }
  } catch {
    isCorrect = false;
  }
  return { isCorrect, score: isCorrect ? fullScore : 0 };
}
