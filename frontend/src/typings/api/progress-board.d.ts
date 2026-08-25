declare namespace Api {
  namespace ProgressBoard {
    // 评估统计
    interface ReviewStats {
      recommend: number; // 推荐选拔人数
      inspect: number; // 考察中人数
      eliminate: number; // 汰换中人数
    }

    // 左侧总览数据
    interface Overview {
      completion: number; // 指标完成率
      qualifiedCount: number; // 学历达标人数
      totalCount: number; // 总人数
      basic: number; // 基础值
      target: number; // 目标值
      color: string; // 颜色标识
      basicElimination: number; // 基础汰换人数
      targetElimination: number; // 目标汰换人数
      reviewStats: ReviewStats; // 评估统计
      progress: string; // 进度描述
    }

    // 右侧各中心数据
    interface CenterItem {
      center: string; // 中心名称
      completion: number | null; // 指标完成率
      qualifiedCount: number | null; // 学历达标人数
      totalCount: number | null; // 总人数
      basic?: number | null; // 基础值
      target?: number | null; // 目标值
      basicElimination: number | null; // 基础汰换人数
      targetElimination: number | null; // 目标汰换人数
      progress: string; // 进度描述
    }

    // 主管本科进度看板数据
    interface SupervisorUGData {
      overview: Overview; // 左侧省区总览（汇总数据）
      centers: CenterItem[]; // 右侧各中心数据
      provinceRow: CenterItem; // 右侧"省区本级"行（仅统计省区直属人员，不含4中心）
    }

    // 营运主管本科进度看板数据
    interface OperationSupervisorUGData {
      overview: Overview; // 左侧省区总览（汇总数据）
      centers: CenterItem[]; // 右侧各中心数据
      provinceRow: CenterItem; // 右侧"省区本级"行
    }

    // 组长大专进度看板数据
    interface TeamLeaderCollegeData {
      overview: Overview; // 左侧省区总览（汇总数据）
      centers: CenterItem[]; // 右侧各中心数据
      provinceRow: CenterItem; // 右侧"省区本级"行
    }

    // 所有四化人才进度看板数据
    interface FourModernizationsData {
      overview: Overview; // 左侧省区总览（汇总数据）
      centers: CenterItem[]; // 右侧各中心数据
      provinceRow: CenterItem; // 右侧"省区本级"行
    }

    // 营运四化人才进度看板数据
    interface OperationFourModernizationsData {
      overview: Overview; // 左侧省区总览（汇总数据）
      centers: CenterItem[]; // 右侧各中心数据
      provinceRow: CenterItem; // 右侧"省区本级"行
    }

    // 网管四化人才进度看板数据（仅省区汇总，无中心明细）
    interface NetworkFourModernizationsData {
      overview: Overview; // 左侧省区总览（汇总数据，来源看板）
      centers: CenterItem[]; // 空数组（仅省区汇总，不细分到中心）
    }

    // 中心四化人才进度看板数据
    interface CenterFourModernizationsData {
      overview: Overview; // 左侧省区总览（汇总数据）
      centers: CenterItem[]; // 右侧各中心数据
      provinceRow: CenterItem; // 右侧"省区本级"行
    }
  }
}
