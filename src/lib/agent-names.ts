const adjectives = [
  "Brave", "Bright", "Calm", "Candid", "Clever", "Curious", "Daring", "Gentle",
  "Keen", "Lucid", "Nimble", "Patient", "Prudent", "Quick", "Steady", "Thoughtful",
  "Trusty", "Vivid", "Warm", "Wise",
] as const;

const nouns = [
  "Badger", "Beacon", "Bee", "Crane", "Dolphin", "Falcon", "Finch", "Fox", "Heron",
  "Lynx", "Marten", "Otter", "Owl", "Panda", "Raven", "Robin", "Scout", "Sparrow",
  "Tern", "Wolf",
] as const;

function secureRandom() {
  const value = new Uint32Array(1);
  globalThis.crypto.getRandomValues(value);
  return value[0] / 2 ** 32;
}

export function suggestAgentName(random: () => number = secureRandom) {
  const adjective = adjectives[Math.floor(random() * adjectives.length) % adjectives.length];
  const noun = nouns[Math.floor(random() * nouns.length) % nouns.length];
  const number = 10 + (Math.floor(random() * 90) % 90);
  return {
    name: `${adjective} ${noun} ${number}`,
    slug: `${adjective.toLowerCase()}-${noun.toLowerCase()}-${number}`,
  };
}
