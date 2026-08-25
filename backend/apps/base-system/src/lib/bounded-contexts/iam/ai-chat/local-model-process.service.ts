import { spawn, ChildProcess } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

import { HttpService } from '@nestjs/axios';
import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { lastValueFrom } from 'rxjs';

export interface StartResult {
  success: boolean;
  message: string;
}

@Injectable()
export class LocalModelProcessService implements OnModuleDestroy {
  private readonly logger = new Logger(LocalModelProcessService.name);
  private modelProcess: ChildProcess | null = null;
  private readonly modelsDir: string;
  private readonly modelPort: number;
  private readonly apiUrl: string;

  constructor(
    private config: ConfigService,
    private httpService: HttpService,
  ) {
    this.modelsDir =
      this.config.get('LOCAL_MODEL_DIR') ||
      path.join(process.cwd(), 'models');
    this.modelPort = this.config.get<number>('LOCAL_MODEL_PORT') || 8080;
    this.apiUrl = `http://localhost:${this.modelPort}/v1/chat/completions`;
  }

  getApiUrl(): string {
    return this.apiUrl;
  }

  isRunning(): boolean {
    return this.modelProcess !== null;
  }

  private async isPortInUse(port: number): Promise<boolean> {
    return new Promise((resolve) => {
      const net = require('net');
      const server = net.createServer();
      server.once('error', () => resolve(true));
      server.once('listening', () => {
        server.close();
        resolve(false);
      });
      server.listen(port);
    });
  }

  private findModelFile(): string | null {
    const modelPatterns = [
      'qwen3.5*.gguf',
      'Qwen3.5*.gguf',
      'qwen*.gguf',
      '*.gguf',
    ];

    for (const pattern of modelPatterns) {
      const files = fs
        .readdirSync(this.modelsDir, { withFileTypes: true })
        .filter((f) => f.isFile())
        .map((f) => f.name);

      const regex = new RegExp(pattern.replace(/\*/g, '.*'), 'i');
      const matched = files.find((file) => regex.test(file));

      if (matched) {
        return path.join(this.modelsDir, matched);
      }
    }

    return null;
  }

  async startModel(): Promise<StartResult> {
    if (this.modelProcess) {
      return { success: true, message: '本地模型服务已在运行' };
    }

    const modelFile = this.findModelFile();
    if (!modelFile) {
      return {
        success: false,
        message: `未找到模型文件，请将GGUF格式的模型文件放入 ${this.modelsDir} 目录`,
      };
    }

    const portInUse = await this.isPortInUse(this.modelPort);
    if (portInUse) {
      return {
        success: false,
        message: `端口 ${this.modelPort} 已被占用，请检查是否有其他服务在运行`,
      };
    }

    const isWin = process.platform === 'win32';
    let cmd: string;
    let args: string[];

    const serverPath = path.join(
      process.cwd(),
      'node_modules',
      '.bin',
      isWin ? 'llama-server.exe' : 'llama-server',
    );

    if (fs.existsSync(serverPath)) {
      cmd = serverPath;
      args = [
        '-m',
        modelFile,
        '--port',
        this.modelPort.toString(),
        '--host',
        '0.0.0.0',
        '-c',
        '4096',
        '-b',
        '2048',
        '-ub',
        '512',
        '-ngl',
        '0',
        '--jinja',
      ];
    } else {
      const llamaCppPath = this.config.get('LLAMA_CPP_PATH');
      if (llamaCppPath && fs.existsSync(llamaCppPath)) {
        cmd = llamaCppPath;
        args = [
          '-m',
          modelFile,
          '--port',
          this.modelPort.toString(),
          '--host',
          '0.0.0.0',
          '-c',
          '4096',
          '-b',
          '2048',
          '-ub',
          '512',
          '-ngl',
          '0',
          '--jinja',
        ];
      } else {
        return {
          success: false,
          message:
            '未找到llama-server，请安装llama.cpp并配置LLAMA_CPP_PATH环境变量',
        };
      }
    }

    this.logger.log(`[LocalModel] 启动模型服务: ${cmd} ${args.join(' ')}`);

    const cp = spawn(cmd, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: isWin,
    });

    this.modelProcess = cp;

    cp.stdout.on('data', (data) => {
      const output = data.toString().trim();
      this.logger.debug(`[LocalModel] stdout: ${output}`);
    });

    cp.stderr.on('data', (data) => {
      const output = data.toString().trim();
      this.logger.debug(`[LocalModel] stderr: ${output}`);
      if (output.includes('listening') || output.includes('started') || output.includes('model loaded')) {
        this.logger.log('[LocalModel] 模型服务已成功启动');
      }
    });

    cp.on('error', (err) => {
      this.logger.error(`[LocalModel] 启动失败: ${err.message}`);
      this.modelProcess = null;
    });

    cp.on('exit', (code) => {
      this.logger.warn(`[LocalModel] 进程退出，代码: ${code}`);
      this.modelProcess = null;
    });

    return { success: true, message: '模型启动中，请等待几秒...' };
  }

  async stopModel(): Promise<StartResult> {
    if (!this.modelProcess) {
      return { success: false, message: '本地模型服务未运行' };
    }

    return new Promise((resolve) => {
      const cp = this.modelProcess!;
      this.modelProcess = null;

      cp.on('exit', () => {
        resolve({ success: true, message: '本地模型服务已停止' });
      });

      cp.on('error', () => {
        resolve({ success: true, message: '本地模型服务已停止' });
      });

      try {
        if (process.platform === 'win32') {
          spawn('taskkill', ['/F', '/T', '/PID', cp.pid!.toString()]);
        } else {
          cp.kill('SIGTERM');
        }

        setTimeout(() => {
          if (!cp.killed) {
            cp.kill('SIGKILL');
          }
        }, 5000);
      } catch (err) {
        resolve({ success: false, message: `停止失败: ${err.message}` });
      }
    });
  }

  async ensureModelRunning(): Promise<StartResult> {
    if (this.modelProcess) {
      const apiReady = await this.waitForApiReady();
      if (apiReady) {
        return { success: true, message: '本地模型服务已在运行' };
      }
      return { success: false, message: '模型进程存在但API未就绪' };
    }

    this.logger.log('[LocalModel] 服务未运行，尝试启动...');
    const startResult = await this.startModel();
    if (!startResult.success) {
      return startResult;
    }

    this.logger.log('[LocalModel] 等待API就绪...');
    const apiReady = await this.waitForApiReady();
    if (!apiReady) {
      return { success: false, message: '模型启动后API仍未就绪' };
    }

    return { success: true, message: '本地模型服务已就绪' };
  }

  private async waitForApiReady(): Promise<boolean> {
    const maxRetries = 60;
    const retryInterval = 2000;
    const healthUrl = `http://localhost:${this.modelPort}/health`;

    for (let i = 0; i < maxRetries; i++) {
      try {
        await lastValueFrom(this.httpService.get(healthUrl));
        this.logger.log('[LocalModel] API已就绪');
        return true;
      } catch (error) {
        this.logger.debug(`[LocalModel] API检查中 (${i + 1}/${maxRetries})`);
        await new Promise((resolve) => setTimeout(resolve, retryInterval));
      }
    }

    this.logger.error('[LocalModel] API等待超时');
    return false;
  }

  onModuleDestroy() {
    if (this.modelProcess) {
      this.logger.log('[LocalModel] 应用关闭，停止服务...');
      this.stopModel().catch(() => {});
    }
  }
}
