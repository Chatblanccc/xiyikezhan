'use strict';

exports.main = async function main() {
  return invokeJob('/v1/internal/jobs/expire-unaccepted-orders');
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
        signal: AbortSignal.timeout(10_000),
      });
      const body = await response.text();
      if (!response.ok) throw new Error(`API returned ${response.status}: ${body.slice(0, 200)}`);
      const result = JSON.parse(body);
      console.log(JSON.stringify({ job: path, ok: true, result }));
      return result;
    } catch (error) {
      lastError = error;
      if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  console.error(JSON.stringify({ job: path, ok: false, message: String(lastError) }));
  throw lastError;
}

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required.`);
  return value;
}
