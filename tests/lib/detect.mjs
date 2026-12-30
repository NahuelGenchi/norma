// Reads the output of a coding tool line by line and tells whether it opened a skill.
// The formats were seen in real runs of Claude Code 2.1.358, OpenCode 2.7.0 and
// Antigravity 1.6.5.
//
//   const detector = createDetector('claude', 'norma');
//   for (const line of output.split('\n')) detector.feedLine(line);
//   detector.opened, detector.openedReason, detector.finalAnswer(), detector.errorText()


function normalizePath(value) {
  return String(value ?? '').replaceAll('\\', '/');
}

function isSkillFile(value, skill) {
  return `/${normalizePath(value)}`.toLowerCase().endsWith(`/skills/${skill}/skill.md`);
}

function mentions(value, skill) {
  const text = typeof value === 'string' ? value : JSON.stringify(value ?? '');
  return new RegExp(`(?:^|[^\w-])${skill}(?:$|[^\w-])`, 'i').test(text);
}

function skillInputLabel(input) {
  if (input && typeof input === 'object') {
    const name = input.skill ?? input.id ?? input.name ?? input.skill_name;
    if (typeof name === 'string' && name.trim()) return name.trim();
  }
  return 'the skill';
}

function inputPath(input) {
  if (!input || typeof input !== 'object') return '';
  return input.file_path ?? input.path ?? input.Path ?? input.TargetFile ?? '';
}

// Agents also read a skill with a shell command such as `cat .../SKILL.md`.
function shellReadsSkill(input, skill) {
  const text = typeof input === 'string' ? input : JSON.stringify(input ?? '');
  return mentions(text, skill) && /\b(?:cat|bat|head|tail|sed|nl|less|more|awk)\b[^|;&]*SKILL\.md/.test(text);
}

function contentToText(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content.map((part) => (typeof part === 'string' ? part : part?.text ?? '')).join('\n');
  }
  return '';
}

function feedClaude(event, det) {
  if (event.type === 'system' && event.subtype === 'init') {
    if (typeof event.model === 'string' && event.model) det.detectedModel = event.model;
    if (typeof event.claude_code_version === 'string' && event.claude_code_version) det.detectedVersion = event.claude_code_version;
    return;
  }
  if (event.type === 'assistant') {
    const content = event.message?.content;
    if (!Array.isArray(content)) return;
    for (const block of content) {
      if (!block || typeof block !== 'object') continue;
      if (block.type === 'tool_use') {
        const name = String(block.name ?? '').toLowerCase();
        if (name === 'skill' && mentions(block.input, det.skill)) det.open(`Skill tool: ${skillInputLabel(block.input)}`);
        const path = inputPath(block.input);
        if (name === 'read' && isSkillFile(path, det.skill)) det.open('Read of SKILL.md');
        if (name === 'bash' && shellReadsSkill(block.input, det.skill)) det.open('Bash read of SKILL.md');
      } else if (block.type === 'text' && typeof block.text === 'string' && block.text) {
        det.textParts.push(block.text);
      }
    }
    return;
  }
  if (event.type === 'user') {
    const content = event.message?.content;
    if (!Array.isArray(content)) return;
    for (const block of content) {
      if (!block || block.type !== 'tool_result') continue;
      const launched = /\bLaunching skill:\s*([\w:-]+)/i.exec(contentToText(block.content));
      if (launched && launched[1].toLowerCase() === det.skill) det.open('Skill launched');
    }
    return;
  }
  if (event.type === 'result') {
    det.resultSeen = true;
    const subtype = String(event.subtype ?? '');
    if (event.is_error === true || (subtype && subtype !== 'success')) {
      det.error = String(event.result ?? event.error ?? (subtype ? `result subtype ${subtype}` : 'the tool reported an error'));
    } else if (typeof event.result === 'string' && event.result.trim()) {
      det.finished = true;
      det.answer = event.result;
    }
  }
}

function feedOpenCode(event, det) {
  const type = String(event.type ?? '');
  if (type === 'tool_use') {
    const part = event.part ?? {};
    const name = String(part.tool ?? '').toLowerCase();
    const input = part.state?.input ?? part.input ?? {};
    if (name === 'skill' && mentions(input, det.skill)) det.open(`skill tool: ${skillInputLabel(input)}`);
    const path = inputPath(input);
    if (name === 'read' && isSkillFile(path, det.skill)) det.open('read of SKILL.md');
    if ((name === 'shell' || name === 'bash') && shellReadsSkill(input, det.skill)) det.open('shell read of SKILL.md');
    return;
  }
  if (type === 'text') {
    const text = String(event.part?.text ?? '');
    if (text) det.textParts.push(text);
    return;
  }
  if (type === 'step_finish') {
    const reason = String(event.part?.reason ?? '');
    if (reason === 'tool-calls') return;
    if (reason === 'error') {
      if (!det.error) det.error = String(event.part?.error ?? 'step finished with an error');
      return;
    }
    det.finished = true;
    return;
  }
  if (type === 'error') {
    const error = event.error ?? {};
    const parts = [error.message, error.data?.message, error.error?.message, error.type, error.name]
      .filter((part) => typeof part === 'string' && part);
    det.error = parts.length ? parts.join(': ') : JSON.stringify(error);
  }
}

function feedAgy(event, det) {
  if (event.event === 'init') {
    if (typeof event.init?.model === 'string' && event.init.model) det.detectedModel = event.init.model;
    return;
  }
  if (event.event === 'step_update') {
    const step = event.step_update ?? {};
    if (step.step_type === 'tool') {
      const info = step.tool_info ?? {};
      const name = String(step.tool_name ?? info.name ?? '').toLowerCase();
      const params = info.parameters ?? {};
      if (name.includes('skill') && mentions(params, det.skill)) det.open(`skill tool: ${skillInputLabel(params)}`);
      const path = inputPath(params);
      if ((name === 'read_file' || name === 'view_file') && isSkillFile(path, det.skill)) det.open('read of SKILL.md');
      if (name === 'run_command' && shellReadsSkill(params, det.skill)) det.open('shell read of SKILL.md');
    }
    if (typeof step.text_delta === 'string' && step.text_delta) det.textParts.push(step.text_delta);
    if (step.error) det.error = String(step.error);
    return;
  }
  if (event.event === 'result') {
    det.resultSeen = true;
    const result = event.result ?? {};
    const status = String(result.status ?? '');
    const response = typeof result.response === 'string' ? result.response : '';
    if (status && status !== 'SUCCESS') {
      det.error = response || `result status ${status}`;
    } else if (response.trim()) {
      det.finished = true;
      det.answer = response;
    }
  }
}

export function createDetector(tool, skill = 'norma') {
  return {
    tool,
    skill,
    opened: false,
    openedReason: '',
    finished: false,
    answer: '',
    textParts: [],
    error: '',
    plainErrors: [],
    detectedModel: null,
    detectedVersion: null,
    resultSeen: false,
    open(reason) {
      if (!this.opened) {
        this.opened = true;
        this.openedReason = reason;
      }
    },
    feedLine(line) {
      const raw = String(line ?? '').replace(/\r$/, '').trim();
      if (!raw) return;
      let event;
      try {
        event = JSON.parse(raw);
      } catch {
        if (this.plainErrors.length < 5 && /error|limit|quota|refus|denied|not logged|auth/i.test(raw)) this.plainErrors.push(raw);
        return;
      }
      if (this.tool === 'claude') feedClaude(event, this);
      else if (this.tool === 'opencode') feedOpenCode(event, this);
      else if (this.tool === 'agy') feedAgy(event, this);
    },
    finalAnswer() {
      if (this.tool === 'opencode') return this.textParts.join('\n').trim();
      return (this.answer || this.textParts.join('').trim()).trim();
    },
    hasAnswer() {
      return this.finished && this.finalAnswer().length > 0;
    },
    errorText() {
      const parts = [];
      if (this.error) parts.push(String(this.error));
      if (this.plainErrors.length) parts.push(...this.plainErrors);
      return parts.join('\n');
    },
  };
}
