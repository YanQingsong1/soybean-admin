declare namespace Api {
  namespace Dashboard1 {
    // 省区指标卡片通用结构
    interface MetricCard {
      completion: number;
      target: number;
      basic: number;
      color: string;
    }

    interface ProvinceMetric extends MetricCard {
      numerator: number;
      denominator: number;
    }

    interface ProvinceReserveTeam extends MetricCard {
      supervisors: number;
      managers: number;
    }

    interface ProvinceTeamLeader extends MetricCard {
      collegeCount: number;
      ugCount: number;
      otherCount: number;
      total: number;
    }

    interface ProvinceIndicators {
      supervisorUndergraduate: {
        all: ProvinceMetric;
        network: ProvinceMetric;
        operation: ProvinceMetric;
      };
      fourModernizations: {
        all: ProvinceMetric;
        network: ProvinceMetric;
        operation: ProvinceMetric;
      };
      teamLeaderCollege: ProvinceTeamLeader;
      reserveTeam: ProvinceReserveTeam;
    }

    // 中心指标
    interface CenterSupervisorUG extends MetricCard {
      ugCount: number;
      nonUgCount: number;
      total: number;
    }

    interface CenterTeamLeaderCollege extends MetricCard {
      collegeCount: number;
      ugCount: number;
      otherCount: number;
      total: number;
    }

    interface CenterFourModern extends MetricCard {
      ugCount: number;
      nonUgCount: number;
      total: number;
    }

    interface CenterReserveTeam extends MetricCard {
      managers: number;
      supervisors: number;
      groupLeaderPT: number;
    }

    interface CenterIndicatorsItem {
      center: string;
      supervisorUndergraduate: CenterSupervisorUG;
      teamLeaderCollege: CenterTeamLeaderCollege;
      fourModernizations: CenterFourModern;
      reserveTeam: CenterReserveTeam;
    }

    // 设置项
    interface IndicatorSettingItem {
      id?: number;
      key: string;
      period: string;
      center?: string | null;
      target: number;
      basic: number;
    }
  }
}
