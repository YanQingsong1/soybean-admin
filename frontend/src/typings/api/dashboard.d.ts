declare namespace Api {
  namespace Dashboard {
    interface Summary {
      entryCount: number;
      retentionRate: number;
      appointmentRate: number;
      entryTarget: number;
      retentionTarget: number;
      appointmentTarget: number;
    }

    interface EntryTrendItem {
      date: string;
      count: number;
    }

    interface EntryTrend {
      center: string;
      data: EntryTrendItem[];
    }

    interface EntryDetail {
      center: string;
      count: number;
      list: { employeeId: string; date: string; name: string }[];
    }

    interface AppointmentDist {
      position: string;
      count: number;
    }

    interface SelectionEligible {
      selectionDate: string;
      list: { center: string; employeeId: string; entryDate: string; name: string }[];
    }

    interface TargetPayload {
      viewType: string;
      periodKey: string;
      center: string;
      entryTarget: number;
      retentionTarget: number;
      appointmentTarget: number;
    }

     interface AppointmentDetailItem {
      employeeId: string;
      date: string;       // MM-DD
      name: string;
      postPosition: string;
    }

    interface AppointmentDetail {
      center: string;
      count: number;
      list: AppointmentDetailItem[];
    }

  }
}
