require('dotenv').config();

async function main() {
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    console.error('Missing OPENAI_API_KEY in environment (.env)');
    process.exitCode = 1;
    return;
  }

  try {
    const res = await fetch('https://api.openai.com/v1/models', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
    });

    if (!res.ok) {
      const text = await res.text();
      console.error(`OpenAI request failed: ${res.status} ${res.statusText}`);
      console.error(text);
      process.exitCode = 1;
      return;
    }

    const data = await res.json();
    const modelIds = Array.isArray(data?.data)
      ? data.data
          .map((m) => m?.id)
          .filter(Boolean)
          .slice(0, 15)
      : [];

    console.log('✅ OPENAI_API_KEY looks valid. Successfully called GET /v1/models');
    if (modelIds.length) {
      console.log('Sample models:');
      for (const id of modelIds) console.log(`- ${id}`);
    }
  } catch (err) {
    console.error('Error while testing OpenAI API key:', err?.message || err);
    process.exitCode = 1;
  }
}

main();
