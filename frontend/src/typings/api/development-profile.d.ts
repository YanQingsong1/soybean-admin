declare namespace Api {
  namespace DevelopmentProfile {
    interface ExtraInfo {
      // 基本信息扩展
      age?: number;
      education?: string;
      major?: string;
      englishLevel?: string;
      // 成长信息扩展
      growthStage?: string;
      selectionStatus?: string;
      nextSelectionDate?: string;
      // 意向信息
      targetPositions?: string[];
      targetCities?: string[];
      transferIntent?: string[];
      // 提交状态
      submittedAt?: string;
    }

    interface Entry {
      id: number;
      employeeId: string;
      name: string;
      age: number | null;
      gender: string;
      educationTag: string | null;
      major: string | null;
      entryDate: string;
      center: string;
      selectionTag: string | null;
      position?: string | null;
      latestRecordDate: string | null;
      trainingDirection: string | null;
      extraInfo: ExtraInfo | null;
    }

    interface List {
      records: Entry[];
      total: number;
      current: number;
      size: number;
    }

    interface SearchParams {
      current: number;
      size: number;
      name?: string;
      center?: string;
      selectionTag?: string;
      trainingDirection?: string;
      entryDateStart?: string;
      entryDateEnd?: string;
    }

    namespace Node {
      type NodeType =
        | 'job_rotation'
        | 'job_fixation'
        | 'agent'
        | 'rotation_exam'
        | 'fixation_exam'
        | 'mentor_review'
        | 'selection'
        | 'appointment';

      interface ScoreItem {
        name: string;
        score: number | null;
      }

      interface RotationData {
        position: string;
        mentor: string;
        startDate: string;
        endDate: string;
      }

      interface ExamData {
        scores: ScoreItem[];
      }

      interface MentorReviewData {
        mentor: string;
        comment: string;
      }

      interface SelectionData {
        result: 'passed' | 'failed';
        date: string;
        weakness: string[];
      }

      interface AppointmentData {
        position: string;
        appointmentDate: string;
      }

      interface Entry {
        id: number;
        profileId: number;
        nodeType: NodeType;
        title: string;
        sortOrder: number;
        nodeData: RotationData | ExamData | MentorReviewData | SelectionData | AppointmentData | Record<string, any> | null;
      }

      interface CreateParams {
        profileId: number;
        nodeType: NodeType;
        title: string;
        sortOrder?: number;
        nodeData?: Record<string, any>;
      }

      interface UpdateParams {
        title?: string;
        sortOrder?: number;
        nodeData?: Record<string, any>;
      }
    }

    /** 员工自助：身份校验结果 */
    interface VerifyResult {
      id: number;
      employeeId: string;
      name: string;
      gender: string;
      center: string;
      entryDate: string;
    }

    /** 员工自助：档案详情（含三类节点） */
    interface CollectDetail {
      profile: Entry;
      nodes: Node.Entry[];
    }
  }
}