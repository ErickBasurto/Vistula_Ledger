import type {
  ApplyUkazRequest,
  CharactersCatalogResponse,
  CompareTimelinesResponse,
  CreateTimelineRequest,
  ForkTimelineRequest,
  HealthResponse,
  OllamaModelInfo,
  SSEEvent,
  ShutdownResponse,
  TimelineDetail,
  TimelineSummary,
  TurnRecord,
  UpdateTimelineRequest,
} from '../types/api';

async function extractErrorMessage(response: Response): Promise<string> {
  const statusPrefix = `Error ${response.status}`;
  try {
    const text = await response.text();
    if (!text.trim()) {
      return `${statusPrefix}: ${response.statusText || 'Solicitud rechazada'}`;
    }
    try {
      const parsed = JSON.parse(text) as { detail?: unknown; message?: unknown };
      if (typeof parsed.detail === 'string') {
        return parsed.detail;
      }
      if (Array.isArray(parsed.detail)) {
        const joined = parsed.detail
          .map((item) =>
            typeof item === 'object' && item !== null && 'msg' in item
              ? String((item as { msg: unknown }).msg)
              : String(item),
          )
          .join('; ');
        if (joined) return joined;
      }
      if (typeof parsed.message === 'string') {
        return parsed.message;
      }
    } catch {
      return text.slice(0, 280);
    }
    return text.slice(0, 280);
  } catch {
    return `${statusPrefix}: No se pudo leer la respuesta del servidor`;
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  });

  if (!response.ok) {
    throw new Error(await extractErrorMessage(response));
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export async function getHealth(): Promise<HealthResponse> {
  return requestJson<HealthResponse>('/api/health');
}

export async function getCharactersCatalog(): Promise<CharactersCatalogResponse> {
  return requestJson<CharactersCatalogResponse>('/api/characters');
}

export async function getOllamaModels(): Promise<{
  ollama_online: boolean;
  models: OllamaModelInfo[];
  default_model?: string;
}> {
  const payload = await requestJson<
    | OllamaModelInfo[]
    | { ollama_online?: boolean; models?: OllamaModelInfo[]; default_model?: string }
  >('/api/ollama/models');

  if (Array.isArray(payload)) {
    return {
      ollama_online: payload.length > 0,
      models: payload,
    };
  }

  const models = Array.isArray(payload.models) ? payload.models : [];
  return {
    ollama_online: payload.ollama_online ?? models.length > 0,
    models,
    default_model: payload.default_model,
  };
}

export async function listTimelines(): Promise<TimelineSummary[]> {
  const payload = await requestJson<TimelineSummary[] | { timelines: TimelineSummary[] }>(
    '/api/timelines',
  );
  if (Array.isArray(payload)) {
    return payload;
  }
  return Array.isArray(payload.timelines) ? payload.timelines : [];
}

export async function getTimeline(timelineId: string): Promise<TimelineDetail> {
  return requestJson<TimelineDetail>(`/api/timelines/${encodeURIComponent(timelineId)}`);
}

export async function createTimeline(payload: CreateTimelineRequest): Promise<TimelineDetail> {
  const created = await requestJson<TimelineDetail | TimelineSummary>('/api/timelines', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if ('turns' in created && Array.isArray(created.turns)) {
    return created;
  }
  return getTimeline(created.id);
}

export async function updateTimeline(
  timelineId: string,
  payload: UpdateTimelineRequest,
): Promise<TimelineSummary> {
  return requestJson<TimelineSummary>(`/api/timelines/${encodeURIComponent(timelineId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteTimeline(timelineId: string): Promise<void> {
  await requestJson<unknown>(`/api/timelines/${encodeURIComponent(timelineId)}`, {
    method: 'DELETE',
  });
}

export async function forkTimeline(
  timelineId: string,
  payload: ForkTimelineRequest,
): Promise<TimelineDetail> {
  const forked = await requestJson<TimelineDetail | TimelineSummary>(
    `/api/timelines/${encodeURIComponent(timelineId)}/fork`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
  if ('turns' in forked && Array.isArray(forked.turns)) {
    return forked;
  }
  return getTimeline(forked.id);
}

export async function compareTimelines(
  baseId: string,
  otherId: string,
): Promise<CompareTimelinesResponse> {
  return requestJson<CompareTimelinesResponse>(
    `/api/timelines/${encodeURIComponent(baseId)}/compare/${encodeURIComponent(otherId)}`,
  );
}

export async function applyUkaz(
  timelineId: string,
  payload: ApplyUkazRequest,
): Promise<TimelineDetail | TurnRecord | Record<string, unknown>> {
  return requestJson<TimelineDetail | TurnRecord | Record<string, unknown>>(
    `/api/timelines/${encodeURIComponent(timelineId)}/ukaz`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export async function exportTimelineMarkdown(timelineId: string): Promise<string> {
  const response = await fetch(
    `/api/timelines/${encodeURIComponent(timelineId)}/export/markdown`,
    {
      method: 'GET',
      headers: {
        Accept: 'text/markdown, text/plain, */*',
      },
    },
  );

  if (!response.ok) {
    throw new Error(await extractErrorMessage(response));
  }

  return response.text();
}

export async function shutdownApp(): Promise<ShutdownResponse> {
  return requestJson<ShutdownResponse>('/api/system/shutdown', {
    method: 'POST',
  });
}

function parseSseFrame(rawFrame: string): SSEEvent | null {
  const lines = rawFrame.split('\n');
  let eventName = 'message';
  const dataLines: string[] = [];

  for (const line of lines) {
    if (!line || line.startsWith(':')) {
      continue;
    }
    if (line.startsWith('event:')) {
      eventName = line.slice(6).trim();
    } else if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).trimStart());
    }
  }

  if (dataLines.length === 0) {
    return null;
  }

  const rawData = dataLines.join('\n');
  try {
    const parsed = JSON.parse(rawData) as unknown;
    return {
      event: eventName,
      data: parsed,
    } as SSEEvent;
  } catch {
    if (eventName === 'turn_error') {
      return {
        event: 'turn_error',
        data: { message: rawData },
      };
    }
    return null;
  }
}

export async function streamNextTurn(
  timelineId: string,
  modelName: string | null | undefined,
  onEvent: (event: SSEEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch(
    `/api/timelines/${encodeURIComponent(timelineId)}/turn/stream`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
      },
      body: JSON.stringify({ model_name: modelName ?? null }),
      signal,
    },
  );

  if (!response.ok) {
    throw new Error(await extractErrorMessage(response));
  }

  if (!response.body) {
    throw new Error('El navegador no soporta lectura en flujo (ReadableStream) para SSE.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  const flushFrames = (finalFlush: boolean) => {
    buffer = buffer.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

    let separatorIndex = buffer.indexOf('\n\n');
    while (separatorIndex !== -1) {
      const frame = buffer.slice(0, separatorIndex);
      buffer = buffer.slice(separatorIndex + 2);
      const parsed = parseSseFrame(frame);
      if (parsed) {
        onEvent(parsed);
      }
      separatorIndex = buffer.indexOf('\n\n');
    }

    if (finalFlush && buffer.trim().length > 0) {
      const parsed = parseSseFrame(buffer);
      buffer = '';
      if (parsed) {
        onEvent(parsed);
      }
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        buffer += decoder.decode();
        flushFrames(true);
        break;
      }
      buffer += decoder.decode(value, { stream: true });
      flushFrames(false);
    }
  } finally {
    reader.releaseLock();
  }
}
