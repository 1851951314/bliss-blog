/**
 * Markdown 渲染与目录（TOC）提取模块
 * 使用 markdown-it + highlight.js/lib/core 按需注册常用语言子集，大幅减小小带宽打包体积。
 */
import MarkdownIt from 'markdown-it';
import hljs from 'highlight.js/lib/core';
import javascript from 'highlight.js/lib/languages/javascript';
import typescript from 'highlight.js/lib/languages/typescript';
import bash from 'highlight.js/lib/languages/bash';
import json from 'highlight.js/lib/languages/json';
import css from 'highlight.js/lib/languages/css';
import xml from 'highlight.js/lib/languages/xml';
import sql from 'highlight.js/lib/languages/sql';
import python from 'highlight.js/lib/languages/python';
import yaml from 'highlight.js/lib/languages/yaml';
import markdown from 'highlight.js/lib/languages/markdown';
import go from 'highlight.js/lib/languages/go';
import rust from 'highlight.js/lib/languages/rust';
import nginx from 'highlight.js/lib/languages/nginx';
import plaintext from 'highlight.js/lib/languages/plaintext';
import 'highlight.js/styles/github-dark-dimmed.css';

// 注册常用代码高亮语言
hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('js', javascript);
hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('ts', typescript);
hljs.registerLanguage('bash', bash);
hljs.registerLanguage('sh', bash);
hljs.registerLanguage('shell', bash);
hljs.registerLanguage('json', json);
hljs.registerLanguage('css', css);
hljs.registerLanguage('html', xml);
hljs.registerLanguage('xml', xml);
hljs.registerLanguage('sql', sql);
hljs.registerLanguage('python', python);
hljs.registerLanguage('py', python);
hljs.registerLanguage('yaml', yaml);
hljs.registerLanguage('yml', yaml);
hljs.registerLanguage('markdown', markdown);
hljs.registerLanguage('md', markdown);
hljs.registerLanguage('go', go);
hljs.registerLanguage('rust', rust);
hljs.registerLanguage('rs', rust);
hljs.registerLanguage('nginx', nginx);
hljs.registerLanguage('caddyfile', nginx);
hljs.registerLanguage('plaintext', plaintext);

/** 目录项结构 */
export interface TocItem {
  id: string;
  level: number;
  text: string;
}

/** 转义 HTML 特殊字符 */
function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** 将标题文本生成稳定的锚点 ID */
function slugifyHeading(text: string, index: number): string {
  const cleaned = text
    .toLowerCase()
    .trim()
    .replace(/[^\w\u4e00-\u9fa5\s-]/g, '')
    .replace(/\s+/g, '-');
  return cleaned ? `sec-${cleaned}-${index}` : `sec-${index}`;
}

/** 单例 markdown-it 实例 */
const md = new MarkdownIt({
  html: false, // 禁止直接嵌入原始 HTML，防止 XSS
  linkify: true,
  breaks: true,
  typographer: true,
  highlight(str: string, lang: string): string {
    const normalizedLang = (lang || '').trim().toLowerCase();
    const displayLang = normalizedLang || 'text';
    let highlighted = '';
    if (normalizedLang && hljs.getLanguage(normalizedLang)) {
      try {
        highlighted = hljs.highlight(str, { language: normalizedLang, ignoreIllegals: true }).value;
      } catch {
        highlighted = escapeHtml(str);
      }
    } else {
      highlighted = escapeHtml(str);
    }
    return `<div class="md-code-block"><div class="md-code-header"><span class="md-code-lang">${escapeHtml(displayLang)}</span><button type="button" class="md-copy-btn" data-code="${encodeURIComponent(str)}">复制</button></div><pre class="hljs"><code>${highlighted}</code></pre></div>`;
  }
});

// 外链自动增加 target="_blank" rel="noopener noreferrer"
const defaultLinkOpen =
  md.renderer.rules.link_open ||
  ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));

md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
  const href = tokens[idx].attrGet('href') || '';
  if (/^https?:\/\//i.test(href)) {
    tokens[idx].attrSet('target', '_blank');
    tokens[idx].attrSet('rel', 'noopener noreferrer');
  }
  return defaultLinkOpen(tokens, idx, options, env, self);
};

/**
 * 渲染 Markdown 文本并同时提取 1–3 级标题目录
 */
export function renderMarkdownWithToc(source: string): { html: string; toc: TocItem[] } {
  const toc: TocItem[] = [];
  const tokens = md.parse(source || '', {});
  let headingCounter = 0;

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token.type === 'heading_open') {
      const level = Number(token.tag.slice(1));
      const inlineToken = tokens[i + 1];
      const text = inlineToken && inlineToken.type === 'inline' ? inlineToken.content.trim() : '';
      if (text && level >= 1 && level <= 3) {
        headingCounter += 1;
        const id = slugifyHeading(text, headingCounter);
        token.attrSet('id', id);
        toc.push({ id, level, text });
      }
    }
  }

  const html = md.renderer.render(tokens, md.options, {});
  return { html, toc };
}
