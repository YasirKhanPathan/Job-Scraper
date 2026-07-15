const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const randomDelay = (min = 3000, max = 8000) => {
  const ms = Math.floor(Math.random() * (max - min + 1)) + min;
  return delay(ms);
};

const humanDelay = () => {
  const base = Math.floor(Math.random() * 4000) + 3000;
  const jitter = Math.floor(Math.random() * 2000);
  return delay(base + jitter);
};

const pageLoadDelay = () => randomDelay(4000, 8000);

const RETRY_ATTEMPTS = 2;
const RETRY_DELAY = 8000;

async function retry(fn, attempts = RETRY_ATTEMPTS) {
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      console.error(`Attempt ${i + 1}/${attempts} failed: ${err.message}`);
      if (i < attempts - 1) {
        const waitTime = RETRY_DELAY * (i + 1) + Math.floor(Math.random() * 3000);
        console.log(`Waiting ${waitTime}ms before retry...`);
        await delay(waitTime);
      } else {
        throw err;
      }
    }
  }
}

module.exports = { delay, randomDelay, humanDelay, pageLoadDelay, retry };
