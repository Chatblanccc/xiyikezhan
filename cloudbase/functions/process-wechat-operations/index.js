'use strict';

exports.main = async function main() {
  return invokeJob('/v1/internal/jobs/process-wechat-operations');
};

async function invokeJob(path) {
  const baseUrl = required('API_BASE_URL').replace(/\/$/, '');
  const token = required('INTERNAL_JOB_TOKEN');
  let lastError;
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const response = await fetch(`${baseUrl}${path}`, {
        method: 'POST',
        headers: { 'x-internal-job-token': token, 'content-type': 'application/json' },
        body: '{}',
        signal: AbortSignal.timeout(20_000),
      });
      const body = await response.text();
      if (!response.ok) throw new Error(`API returned ${response.status}`);
      const result = JSON.parse(body);
      // The endpoint returns aggregate counters only. Do not add request headers,
      // customer records, API response bodies, or WeChat credentials to this log.
      console.log(JSON.stringify({ job: path, ok: true, result }));
      return result;
    } catch (error) {
      lastError = error;
      if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  console.error(JSON.stringify({ job: path, ok: false, errorCode: 'JOB_INVOCATION_FAILED' }));
  throw lastError;
}

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required.`);
  return value;
}
