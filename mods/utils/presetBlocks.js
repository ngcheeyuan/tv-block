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
  { id: 'UChGJGhZ9SOOHvBB0Y4DOO_w', name: "Ryan's World" },
  { id: 'UC2tsySbe9TNrI-xh2lximHA', name: 'A4' },
  { id: 'UCJplp5SjeGSdVdwsfb9Q7lQ', name: 'Like Nastya' },
  { id: 'UC_8PAD0Qmi6_gpe77S1Atgg', name: 'Mister Max' },
  { id: 'UCcartHVtvAUzfajflyeT_Gg', name: 'Miss Katy' },
  { id: 'UCBXNpF6k2n8dsI6nBH8q4sQ', name: '123 GO!' },
  { id: 'UC_O-vmjpkom1m5shISID94g', name: '123 GO! CHALLENGE' },
  { id: 'UC295-Dw_tDNtZXFeAPAW6Aw', name: '5-Minute Crafts' },
  { id: 'UCvHhQJcsnDEoVMZWA5xnRZA', name: 'La La Life' },
  { id: 'UCWwqHwqLSrdWMgp5DZG5Dzg', name: 'Troom Troom' },
  { id: 'UCSf0s2ogUVYpJPuzW1zpAOg', name: 'LankyBox' },
  { id: 'UCgFXm4TI8htWmCyJ6cVPG_A', name: 'Toys and Colors' },
  { id: 'UCtNBFUsxj2YVbEc5HquzFqg', name: 'Carter Sharer' },
  { id: 'UCfw8x3VR-ElcaWW2Tg_jgSA', name: 'Rebecca Zamolo' },
  { id: 'UC5Hi0UkephOloKgZKLM9e-w', name: 'The Anazala Family' },
  { id: 'UCI3szCgzGTRBTF_2dVaTZdQ', name: 'Salish' },
  { id: 'UCZs0WwC0Dn_noiQE2BHSTKg', name: 'Alejo Igoa' },
  { id: 'UCyps-v4WNjWDnYRKmZ4BUGw', name: 'Airrack' }
];

export function addPreset(blocked, seeded, preset = PRESET) {
  const fresh = preset.filter((channel) => !seeded.includes(channel.id));
  return {
    blocked: blocked.concat(fresh.filter((channel) => !blocked.some((b) => b.id === channel.id))),
    seeded: seeded.concat(fresh.map((channel) => channel.id))
  };
}
