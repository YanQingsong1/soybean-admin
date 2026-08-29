import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';
import { HttpModule } from '@nestjs/axios';
import { ExecutionContext, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { TerminusModule } from '@nestjs/terminus';
import { ThrottlerModule, ThrottlerStorage } from '@nestjs/throttler';
import { ThrottlerStorageRecord } from '@nestjs/throttler/dist/throttler-storage-record.interface';
import * as casbin from 'casbin';
import { Redis } from 'ioredis';

import { BootstrapModule } from '@lib/bootstrap/bootstrap.module';
import config, {
  ConfigKeyPaths,
  IThrottlerConfig,
  throttlerConfigToken,
  IRedisConfig,
  redisRegToken,
} from '@lib/config';
import { ISecurityConfig, securityRegToken } from '@lib/config/security.config';
import { GlobalCqrsModule } from '@lib/global/global.module';
import { SharedModule } from '@lib/global/shared.module';
import { AuthZModule, AUTHZ_ENFORCER, PrismaAdapter } from '@lib/infra/casbin';
import { AllExceptionsFilter } from '@lib/infra/filters/all-exceptions.filter';
import { ApiKeyModule } from '@lib/infra/guard/api-key/api-key.module';
import { JwtAuthGuard } from '@lib/infra/guard/jwt.auth.guard';
import { JwtStrategy } from '@lib/infra/strategies/jwt.passport-strategy';
import { LoggerModule } from '@lib/logger';
import { IAuthentication } from '@lib/typings/global';
import { getConfigPath } from '@lib/utils/env';

import { ApiModule } from './api/api.module';
import { ActiveStudentController } from './api/iam/rest/active-student.controller';
import { DevelopmentProfileController } from './api/iam/rest/development-profile.controller';
import { DevelopmentProfileNodeController } from './api/iam/rest/development-profile-node.controller';
import { DevelopmentProfileCollectController } from './api/iam/rest/development-profile-collect.controller';
import { AiChatController } from './api/iam/rest/ai-chat.controller';
import { DashboardController } from './api/iam/rest/dashboard.controller';
import { Dashboard1Controller } from './api/iam/rest/dashboard1.controller';
import { EmployeeController } from './api/iam/rest/employee.controller';
import { DataExportController } from './api/iam/rest/data-export.controller';
import { ExportHistoryController } from './api/iam/rest/export-history.controller';
import { ExportController } from './api/iam/rest/export.controller';
import { IndicatorSettingController } from './api/iam/rest/indicator-setting.controller';
import { KnowledgeController } from './api/iam/rest/knowledge.controller';
import { LocalModelController } from './api/iam/rest/local-model.controller';
import { NewStudentEntryController } from './api/iam/rest/new-student-entry.controller';
import { PromotionController } from './api/iam/rest/promotion.controller';
import { ResignedStudentController } from './api/iam/rest/resigned-student.controller';
import { ProgressBoardController } from './api/iam/rest/progress-board.controller';
import { ProvinceController } from './api/iam/rest/province.controller';
import { TalentWorkbenchController } from './api/iam/rest/talent-workbench.controller';
import { QuestionController } from './api/iam/rest/question.controller';
import { TestPaperController } from './api/iam/rest/test-paper.controller';
import { ExamController } from './api/iam/rest/exam.controller';
import { ExamDistributionController } from './api/iam/rest/exam-distribution.controller';
import { ProvinceScopeInterceptor } from './province-scope.interceptor';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ImportActiveStudentHandler } from './lib/bounded-contexts/iam/active-student/commands/import-active-student.handler';
import { PageActiveStudentsHandler } from './lib/bounded-contexts/iam/active-student/queries/page-active-students.handler';
import { PageDevelopmentProfilesHandler } from './lib/bounded-contexts/iam/development-profile/queries/page-development-profiles.handler';
import { CreateNodeHandler } from './lib/bounded-contexts/iam/development-profile-node/commands/node.handler';
import { UpdateNodeHandler } from './lib/bounded-contexts/iam/development-profile-node/commands/node.handler';
import { DeleteNodeHandler } from './lib/bounded-contexts/iam/development-profile-node/commands/node.handler';
import { ListNodesByProfileHandler } from './lib/bounded-contexts/iam/development-profile-node/queries/list-nodes.handler';
import { CreateQuestionHandler, DeleteQuestionHandler, UpdateQuestionHandler } from './lib/bounded-contexts/iam/question/commands/question.handler';
import { PageQuestionsHandler } from './lib/bounded-contexts/iam/question/queries/question.handler';
import { CreateTestPaperHandler, DeleteTestPaperHandler, UpdateTestPaperHandler } from './lib/bounded-contexts/iam/test-paper/commands/test-paper.handler';
import { GetTestPaperDetailHandler, PageTestPapersHandler } from './lib/bounded-contexts/iam/test-paper/queries/test-paper.handler';
import { CreateExamRecordHandler, SubmitExamHandler } from './lib/bounded-contexts/iam/exam/commands/exam.handler';
import { CreateExamDistributionHandler, VerifyDistributeHandler } from './lib/bounded-contexts/iam/exam/commands/exam-distribution.handler';
import { GetExamResultHandler, PageExamRecordsHandler, StartExamByTokenHandler } from './lib/bounded-contexts/iam/exam/queries/exam.handler';
import { AgentService } from './lib/bounded-contexts/iam/ai-chat/agent/agent.service';
import { SkillRegistry } from './lib/bounded-contexts/iam/ai-chat/agent/skill-registry';
import { AiChatService } from './lib/bounded-contexts/iam/ai-chat/ai-chat.service';
import { DataExportService } from './lib/bounded-contexts/iam/ai-chat/data-export.service';
import { ExportService } from './lib/bounded-contexts/iam/ai-chat/export.service';
import { CloudLlmClient } from './lib/bounded-contexts/iam/ai-chat/llm/cloud-llm.client';
import { LlmClientFactory } from './lib/bounded-contexts/iam/ai-chat/llm/llm-client.factory';
import { LocalLlmClient } from './lib/bounded-contexts/iam/ai-chat/llm/local-llm.client';
import { LocalModelProcessService } from './lib/bounded-contexts/iam/ai-chat/local-model-process.service';
import { QueryTemplateService } from './lib/bounded-contexts/iam/ai-chat/query-template.service';
import { RagService } from './lib/bounded-contexts/iam/ai-chat/rag.service';
import { ApiQuerySkill } from './lib/bounded-contexts/iam/ai-chat/skills/api-query.skill';
import { AskUserSkill } from './lib/bounded-contexts/iam/ai-chat/skills/ask-user.skill';
import { CallApiSkill } from './lib/bounded-contexts/iam/ai-chat/skills/call-api.skill';
import { ExportInteractiveSkill } from './lib/bounded-contexts/iam/ai-chat/skills/export-interactive.skill';
import { RagSearchSkill } from './lib/bounded-contexts/iam/ai-chat/skills/rag-search.skill';
import { SqlInteractiveSkill } from './lib/bounded-contexts/iam/ai-chat/skills/sql-interactive.skill';
import { SqlQuerySkill } from './lib/bounded-contexts/iam/ai-chat/skills/sql-query.skill';
import { SqlService } from './lib/bounded-contexts/iam/ai-chat/sql.service';
import { DashboardService } from './lib/bounded-contexts/iam/dashboard/dashboard.service';
import { Dashboard1Service } from './lib/bounded-contexts/iam/dashboard1/dashboard1.service';
import { CreateEmployeeHandler } from './lib/bounded-contexts/iam/employee/commands/create-employee.handler';
import { DeleteEmployeeHandler } from './lib/bounded-contexts/iam/employee/commands/delete-employee.handler';
import { DeleteEmployeesHandler } from './lib/bounded-contexts/iam/employee/commands/delete-employees.handler';
import { ImportEmployeeHandler } from './lib/bounded-contexts/iam/employee/commands/import-employee.handler';
import { ImportSelectionTagHandler } from './lib/bounded-contexts/iam/employee/commands/import-selection-tag.handler';
import { UpdateEmployeeHandler } from './lib/bounded-contexts/iam/employee/commands/update-employee.handler';
import { PageEmployeesHandler } from './lib/bounded-contexts/iam/employee/queries/page-employees.handler';
import { KnowledgeService } from './lib/bounded-contexts/iam/knowledge/knowledge.service';
import { ProvinceCenterService } from './lib/bounded-contexts/iam/province/province-center.service';
import { ProvinceService } from './lib/bounded-contexts/iam/province/province.service';
import { CreateNewStudentEntryHandler } from './lib/bounded-contexts/iam/new-student-entry/commands/create-new-student-entry.handler';
import { DeleteNewStudentEntryHandler } from './lib/bounded-contexts/iam/new-student-entry/commands/delete-new-student-entry.handler';
import { ImportNewStudentEntryHandler } from './lib/bounded-contexts/iam/new-student-entry/commands/import-new-student-entry.handler';
import { UpdateNewStudentEntryHandler } from './lib/bounded-contexts/iam/new-student-entry/commands/update-new-student-entry.handler';
import { PageNewStudentEntriesHandler } from './lib/bounded-contexts/iam/new-student-entry/queries/page-new-student-entries.handler';
import { ImportPromotionHandler } from './lib/bounded-contexts/iam/promotion/commands/import-promotion.handler';
import { PagePromotionsHandler } from './lib/bounded-contexts/iam/promotion/queries/page-promotions.handler';
import { ImportResignedStudentHandler } from './lib/bounded-contexts/iam/resigned-student/commands/import-resigned-student.handler';
import { PageResignedStudentsHandler } from './lib/bounded-contexts/iam/resigned-student/queries/page-resigned-students.handler';
import { TalentWorkbenchService } from './lib/bounded-contexts/iam/talent/talent-workbench.service';
import { ProgressBoardService } from './lib/bounded-contexts/iam/talent/progress-board.service';
import { WpsTokenService } from './lib/bounded-contexts/iam/talent/wps-token.service';
import { WpsSyncService } from './lib/bounded-contexts/iam/talent/wps-sync.service';

const strategies = [JwtStrategy];

class ThrottlerStorageAdapter implements ThrottlerStorage {
  constructor(private readonly storageService: ThrottlerStorageRedisService) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerStorageRecord> {
    return this.storageService.increment(
      key,
      ttl,
      limit,
      blockDuration,
      throttlerName,
    );
  }
}

@Module({
  imports: [
    LoggerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: async (configService: ConfigService) => {
        return {
          console: true,
          file: true,
          filename: 'logs/base-system-%DATE%.log',
          level:
            configService.get('NODE_ENV') === 'production' ? 'info' : 'debug',
          maxSize: '50m',
          maxFiles: '14d',
        };
      },
    }),
    TerminusModule,
    ConfigModule.forRoot({
      isGlobal: true,
      expandVariables: true,
      envFilePath: ['.env.local', `.env.${process.env.NODE_ENV}`, '.env'],
      load: [...Object.values(config)],
    }),
    AuthZModule.register({
      imports: [ConfigModule],
      enforcerProvider: {
        provide: AUTHZ_ENFORCER,
        useFactory: async (configService: ConfigService) => {
          const adapter = await PrismaAdapter.newAdapter();
          const { casbinModel } = configService.get<ISecurityConfig>(
            securityRegToken,
            {
              infer: true,
            },
          );
          const casbinModelPath = getConfigPath(casbinModel);
          return casbin.newEnforcer(casbinModelPath, adapter);
        },
        inject: [ConfigService],
      },
      userFromContext: (ctx: ExecutionContext) => {
        const request = ctx.switchToHttp().getRequest();
        const user: IAuthentication = request.user;
        return user;
      },
    }),
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService<ConfigKeyPaths>) => {
        const { ttl, limit, errorMessage } =
          configService.get<IThrottlerConfig>(throttlerConfigToken, {
            infer: true,
          });

        const redisOpts = configService.get<IRedisConfig>(redisRegToken, {
          infer: true,
        });

        let throttlerStorageRedisService: ThrottlerStorageRedisService;

        if (redisOpts.mode === 'cluster') {
          throttlerStorageRedisService = new ThrottlerStorageRedisService(
            new Redis.Cluster(redisOpts.cluster),
          );
        } else {
          throttlerStorageRedisService = new ThrottlerStorageRedisService(
            new Redis({
              host: redisOpts.standalone.host,
              port: redisOpts.standalone.port,
              password: redisOpts.standalone.password,
              db: redisOpts.standalone.db,
            }),
          );
        }

        const storageAdapter = new ThrottlerStorageAdapter(
          throttlerStorageRedisService,
        );

        return {
          errorMessage: errorMessage,
          throttlers: [{ ttl, limit }],
          storage: storageAdapter,
        };
      },
    }),

    GlobalCqrsModule,
    ApiModule,
    SharedModule,
    ApiKeyModule,
    BootstrapModule,
    HttpModule,
  ],
  controllers: [
    AppController,
    NewStudentEntryController,
    ResignedStudentController,
    PromotionController,
    ActiveStudentController,
    DevelopmentProfileController,
    DevelopmentProfileNodeController,
    DevelopmentProfileCollectController,
    DashboardController,
    EmployeeController,
    Dashboard1Controller,
    IndicatorSettingController,
    AiChatController,
    TalentWorkbenchController,
    ProgressBoardController,
    ProvinceController,
    KnowledgeController,
    ExportController,
    LocalModelController,
    ExportHistoryController,
    DataExportController,
    QuestionController,
    TestPaperController,
    ExamController,
    ExamDistributionController,
  ],
  providers: [
    AppService,
    ...strategies,

    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    // 全局省区作用域拦截器：JWT Guard 之后、Controller 之前注入 AsyncLocalStorage
    { provide: APP_INTERCEPTOR, useClass: ProvinceScopeInterceptor },

    PageNewStudentEntriesHandler,
    CreateNewStudentEntryHandler,
    UpdateNewStudentEntryHandler,
    DeleteNewStudentEntryHandler,
    ImportNewStudentEntryHandler,
    PageResignedStudentsHandler,
    ImportResignedStudentHandler,
    PagePromotionsHandler,
    ImportPromotionHandler,
    PageActiveStudentsHandler,
    PageDevelopmentProfilesHandler,
    CreateNodeHandler,
    UpdateNodeHandler,
    DeleteNodeHandler,
    ListNodesByProfileHandler,
    PageQuestionsHandler,
    CreateQuestionHandler,
    UpdateQuestionHandler,
    DeleteQuestionHandler,
    PageTestPapersHandler,
    GetTestPaperDetailHandler,
    CreateTestPaperHandler,
    UpdateTestPaperHandler,
    DeleteTestPaperHandler,
    CreateExamRecordHandler,
    SubmitExamHandler,
    CreateExamDistributionHandler,
    VerifyDistributeHandler,
    StartExamByTokenHandler,
    GetExamResultHandler,
    PageExamRecordsHandler,
    ImportActiveStudentHandler,
    DashboardService,
    PageEmployeesHandler,
    CreateEmployeeHandler,
    UpdateEmployeeHandler,
    DeleteEmployeeHandler,
    DeleteEmployeesHandler,
    ImportEmployeeHandler,
    ImportSelectionTagHandler,
    Dashboard1Service,
    ProvinceService,
    ProvinceCenterService,
    AiChatService,
    SqlService,
    RagService,
    LocalModelProcessService,
    CloudLlmClient,
    LocalLlmClient,
    LlmClientFactory,
    ExportService,
    QueryTemplateService,
    TalentWorkbenchService,
    ProgressBoardService,
    WpsTokenService,
    WpsSyncService,
    KnowledgeService,
    AgentService,
    SkillRegistry,
    ApiQuerySkill,
    AskUserSkill,
    CallApiSkill,
    RagSearchSkill,
    SqlQuerySkill,
    SqlInteractiveSkill,
    ExportInteractiveSkill,
    DataExportService,
  ],
})
export class AppModule {}
