import { Injectable, Logger } from '@nestjs/common';

/**
 * 金山文档 AirScript 脚本令牌管理
 *
 * 使用方式（参考 https://blog.csdn.net/qq_53245353/article/details/163262417）：
 *  1. 在 WPS 云文档中打开「效率 → 高级开发 → AirScript 脚本编辑器」
 *  2. 在「文档共享脚本」区域新建脚本，粘贴对应代码并保存
 *  3. 点击盾牌图标「脚本令牌」→ 创建脚本令牌
 *  4. 点击脚本名旁边的「...」→「复制脚本 webhook」
 *  5. 将脚本令牌和两个 webhook 链接填入环境变量
 *
 * 环境变量：
 *   WPS_AIRSCRIPT_TOKEN            - 脚本令牌
 *   WPS_SYNC_TO_WPS_WEBHOOK        - 「同步到WPS」脚本的 webhook 链接
 *   WPS_SYNC_FROM_WPS_WEBHOOK      - 「从WPS同步」脚本的 webhook 链接
 *
 * webhook 链接格式：
 *   https://www.kdocs.cn/api/v3/ide/file/{file_id}/script/{script_id}/sync_task
 */
@Injectable()
export class WpsTokenService {
  private readonly logger = new Logger(WpsTokenService.name);

  /** 脚本令牌（AirScript-Token） */
  get airscriptToken(): string {
    const token = process.env.WPS_AIRSCRIPT_TOKEN ?? '3vCOaXQ2P6aVk2jE30XqPd';
    if (!token) {
      this.logger.warn('WPS 脚本令牌未配置，请设置环境变量 WPS_AIRSCRIPT_TOKEN');
    }
    return token;
  }

  /** 「同步到WPS」脚本的 webhook URL */
  get syncToWpsWebhook(): string {
    return process.env.WPS_SYNC_TO_WPS_WEBHOOK ?? 'https://www.kdocs.cn/api/v3/ide/file/540264589886/script/V2-5lQxmShNkwbx7EMv7DGK8O/sync_task';
  }

  /** 「从WPS同步」脚本的 webhook URL */
  get syncFromWpsWebhook(): string {
    return process.env.WPS_SYNC_FROM_WPS_WEBHOOK ?? 'https://www.kdocs.cn/api/v3/ide/file/540264589886/script/V2-46BZJoJ8CwQK8AsnC4XSAO/sync_task';
  }

  /** 校验配置是否完整 */
  validateForSyncToWps(): void {
    if (!this.airscriptToken) throw new Error('环境变量 WPS_AIRSCRIPT_TOKEN 未配置');
    if (!this.syncToWpsWebhook) throw new Error('环境变量 WPS_SYNC_TO_WPS_WEBHOOK 未配置');
  }

  validateForSyncFromWps(): void {
    if (!this.airscriptToken) throw new Error('环境变量 WPS_AIRSCRIPT_TOKEN 未配置');
    if (!this.syncFromWpsWebhook) throw new Error('环境变量 WPS_SYNC_FROM_WPS_WEBHOOK 未配置');
  }

  /**
   * 调用 AirScript 同步执行接口（sync_task）
   * 返回 { data: { result, logs }, status, error }
   * 超时设为 3 分钟（AirScript 脚本执行可能较慢）
   */
  async callScript(webhookUrl: string, argv: Record<string, any>): Promise<any> {
    const token = this.airscriptToken;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 180_000);

    let resp: Response;
    try {
      resp = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'AirScript-Token': token,
        },
        body: JSON.stringify({ Context: { argv } }),
        signal: controller.signal,
      });
    } catch (err: any) {
      clearTimeout(timeoutId);
      if (err?.name === 'AbortError') {
        throw new Error('AirScript 脚本执行超时（3 分钟），请检查脚本是否有死循环或数据量过大');
      }
      throw err;
    }
    clearTimeout(timeoutId);

    const text = await resp.text();
    let json: any;
    try {
      json = JSON.parse(text);
    } catch {
      throw new Error(`AirScript 调用失败：HTTP ${resp.status}, body=${text.slice(0, 800)}`);
    }

    if (!resp.ok) {
      const detail =
        typeof json === 'object' && json !== null
          ? JSON.stringify(json)
          : String(json ?? text);
      throw new Error(`AirScript 调用失败：HTTP ${resp.status}, ${detail.slice(0, 800)}`);
    }

    // 检查脚本执行是否出错
    if (json.error) {
      throw new Error(`AirScript 脚本执行错误: ${json.error}`);
    }

    // 打印 AirScript 日志（便于调试）
    const logs: any[] = json?.data?.logs ?? [];
    if (logs.length > 0) {
      for (const log of logs) {
        const args = (log?.args ?? []).join(' ');
        this.logger.debug(`[AirScript] ${args}`);
      }
    }

    return json;
  }
}
