/**
 * 服务商地址的整理。放在单独的文件里，config.mjs（解析配置）和 custom.mjs（自定义服务商）都要用，互相引用会绕成圈。
 */

/** Azure OpenAI 没指定 api-version 时用的版本（正式发布的版本） */
export const DEFAULT_AZURE_VERSION = "2024-10-21";

/** Gemini 原生接口的地址前缀（画图用 :generateContent） */
export const GEMINI_ROOT = "https://generativelanguage.googleapis.com/v1beta";

/**
 * 这个地址是不是 Google 的 Gemini 接口（官方的 OpenAI 兼容地址 …/v1beta/openai 也算）。
 * @param {string} url 服务商地址
 * @returns {boolean} 是 generativelanguage.googleapis.com 就返回 true
 */
export const isGeminiURL = url => /^https:\/\/generativelanguage\.googleapis\.com(?:[/:?#]|$)/i.test(url.trim());

/**
 * 把网址拆成「路径主体」和「查询参数」（不含前导 ?，去掉末尾 # 锚点）。
 * 路径主体会去掉末尾多余的斜杠，方便后续安全拼接 /v1、/chat/completions、/models 等路径，
 * 避免把路径错拼到 ?sharecode=… 这类查询参数的后面。
 * @param {string} raw 原始网址
 * @returns {{base:string,query:string}} 路径主体与查询参数
 */
export function splitURL(raw) {
	const noHash = raw.trim().split("#")[0];
	const cut = noHash.indexOf("?");
	const base = (cut < 0 ? noHash : noHash.slice(0, cut)).replace(/\/+$/, "");
	const query = cut < 0 ? "" : noHash.slice(cut + 1);
	return { base, query };
}

/**
 * 把路径主体与一段或多段查询参数重新拼回完整网址。
 * @param {string} base 路径主体（不含 ?）
 * @param {...string} queries 查询参数片段（不含前导 ?，空串自动忽略）
 * @returns {string} 完整网址
 */
export function withQuery(base, ...queries) {
	const merged = queries.filter(Boolean).join("&");
	return merged ? `${base}?${merged}` : base;
}

/**
 * 规范中转地址：必须以 http(s):// 开头；只写了域名时自动补 /v1，并保留原有的查询参数（如 ?sharecode=…）。
 * @param {string} raw 用户填写的地址
 * @returns {string} 规范后的地址；不合法时返回空字符串
 */
export function normalizeRelayURL(raw) {
	const { base, query } = splitURL(raw);
	if (!/^https?:\/\/[^/\s]+/i.test(base)) return "";
	const normalized = /^https?:\/\/[^/]+$/i.test(base) ? `${base}/v1` : base;
	return withQuery(normalized, query);
}

/**
 * 整理 Azure OpenAI 的地址。Azure 的接口是 {资源地址}/openai/deployments/{部署名}/chat/completions?api-version=…，
 * 所以这里只留下资源地址：用户多写的 /openai、/openai/v1、/openai/deployments/…（整条接口地址）都去掉；
 * 地址后面带的 ?api-version=… 单独取出来，没带就用默认版本。不会自动补 /v1（Azure 没有这一段）。
 * @param {string} raw 用户填写的地址
 * @returns {{baseURL:string,apiVersion:string}|null} 资源地址和 api-version；不合法时返回 null
 */
export function normalizeAzureURL(raw) {
	const text = raw.trim();
	const cut = text.indexOf("?");
	const head = (cut < 0 ? text : text.slice(0, cut)).replace(/\/+$/, "");
	if (!/^https?:\/\/[^/\s]+/i.test(head)) return null;
	const query = cut < 0 ? "" : text.slice(cut + 1);
	const version = /(?:^|&)api-version=([^&#\s]+)/i.exec(query)?.[1];
	return { baseURL: head.replace(/\/openai(?:\/(?:deployments\/[^/]+(?:\/.*)?|v1(?:\/.*)?))?$/i, ""), apiVersion: version ?? DEFAULT_AZURE_VERSION };
}
