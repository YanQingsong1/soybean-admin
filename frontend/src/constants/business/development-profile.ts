export const genderRecord: Record<string, string> = {
  male: '男',
  female: '女',
};

export const nodeTypeRecord: Record<string, string> = {
  job_rotation: '轮岗',
  job_fixation: '定岗',
  agent: '代管',
  rotation_exam: '轮岗考试',
  fixation_exam: '定岗考试',
  mentor_review: '导师评价',
  selection: '选拔',
  appointment: '任命',
};

export const nodeTypeColor: Record<string, string> = {
  job_rotation: '#3b82f6',
  job_fixation: '#22c55e',
  agent: '#f59e0b',
  rotation_exam: '#8b5cf6',
  fixation_exam: '#ec4899',
  mentor_review: '#06b6d4',
  selection: '#f97316',
  appointment: '#6366f1',
};

export const nodeTypeIcon: Record<string, string> = {
  job_rotation: '🔄',
  job_fixation: '📌',
  agent: '🤝',
  rotation_exam: '📝',
  fixation_exam: '🎯',
  mentor_review: '⭐',
  selection: '🏁',
  appointment: '🏆',
};

/** 培养方向 / 意向岗位 可选项（drawer 培养方向、collect-detail 意向岗位共用） */
export const trainingDirectionOptions: string[] = [
  '中心操作（组长、主管）',
  '人力资源',
  '行政保障',
  '财务管理',
  '运能调度',
  '工艺工程（设备）',
  '营运管理',
  '高品质',
  '国际（要求六级通过）',
];

/** 意向城市可选项 */
export const targetCityOptions: string[] = [
  '南昌',
  '赣州',
  '横峰',
  '武汉',
  '武昌',
  '荆州',
  '襄阳',
  '郑州',
  '新乡',
  '漯河',
  '商丘',
  '长沙',
  '衡阳',
  '常德',
];

/** 外调意愿可选项 */
export const transferIntentOptions: string[] = [
  '上海总部',
  '省内外调',
  '仅周边省份（华中 华北等地区）',
  '可接受边境省份（东北 西南 华南等地区）',
  '不接受外调',
];