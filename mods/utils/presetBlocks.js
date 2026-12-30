// Starting block list. Each entry is added to the TV's blocked list once, so an unblocked channel stays unblocked.
export const PRESET = [
  { id: 'UCyagEfIN1okQ-s996XAqCFQ', name: 'Zhong' },
  { id: 'UCCLTpCYkAI939xEUpMShAeA', name: 'ZHONG MOVIES' },
  { id: 'UCcC8d0K-NdtSHs95NCQ683Q', name: 'Zhong Gaming' },
  { id: 'UCOKv-bQOCCfZp5vftTZ4MKg', name: 'Zhong Clips' },
  { id: 'UCC-RHF_77zQdKcA75hr5oTQ', name: 'FGTeeV' },
  { id: 'UCwIWAbIeu0xI0ReKWOcw3eg', name: 'Unspeakable' },
  { id: 'UCJZam2u1G0syq3kyqrCXrNw', name: 'PrestonPlayz' },
  { id: 'UC70Dib4MvFfT1tU6MqeyHpQ', name: 'Preston' },
  { id: 'UC2uQvUg3YYzoOtj1yZLT0Ow', name: 'FoltynPlays' },
  { id: 'UCX6OQ3DkcsbYNE6H8uQQuVA', name: 'MrBeast' },
  { id: 'UCIPPMRA040LQr5QPyJEbmXA', name: 'MrBeast Gaming' },
  { id: 'UC4-79UOlP48-QNGgCko5p2g', name: 'MrBeast 2' },
  { id: 'UCbp9MyKCTEww4CxEzc_Tp0Q', name: 'Stokes Twins' },
  { id: 'UCKaCalz5N5ienIbfPzEbYuA', name: 'Jordan Matter' },
  { id: 'UCPuEAY09CtdTzFNWuqVZgDw', name: 'Topper Guild' },
  { id: 'UCwVg9btOceLQuNCdoQk9CXg', name: 'Ben Azelart' },
  { id: 'UC56D-IHcUvLVFTX_8NpQMXg', name: 'Brent Rivera' },
  { id: 'UCvlE5gTbOvjiolFlEm-c_Ow', name: 'Vlad and Niki' },
  { id: 'UCk8GzjMOrta8yxDcKfylJYw', name: '✿ Kids Diana Show' },
  { id: 'UChGJGhZ9SOOHvBB0Y4DOO_w', name: "Ryan's World" }
];

export function addPreset(blocked, seeded, preset = PRESET) {
  const fresh = preset.filter((channel) => !seeded.includes(channel.id));
  return {
    blocked: blocked.concat(fresh.filter((channel) => !blocked.some((b) => b.id === channel.id))),
    seeded: seeded.concat(fresh.map((channel) => channel.id))
  };
}
