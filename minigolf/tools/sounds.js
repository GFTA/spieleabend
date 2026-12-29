// The sounds of Minigolf, cut out of recordings: node tools/sounds.js <folder with the recordings> <ffmpeg> [fx|amb|mus]
// How it works: ../../scripts/sounds.js. Where they come from (all CC0): public/sound/CREDITS.txt
"use strict";
const { Snd, mix, build } = require("../../scripts/sounds.js");
const B = (n, a, b) => Snd.of(`bsb/${n}.ogg`, a, b), R1 = (n, a, b) => Snd.of(`packs/x_100_CC0_SFX_0/${n}.ogg`, a, b), R2 = (n, a, b) => Snd.of(`packs/x_sfx_100_v2/sfx100v2_${n}.ogg`, a, b), WM = (n, a, b) => Snd.of(`packs/y_100-CC0-wood-metal-SFX/${n}.ogg`, a, b), BF = (n, a, b) => Snd.of(`packs/y_sfx_breaking_and_falling/bfh1_${n}.ogg`, a, b), BG = (n, a, b) => Snd.of(`packs/y_25-CC0-bang-sfx/${n}.ogg`, a, b), WA = (n, a, b) => Snd.of(`packs/x_water_splash_slime_sfx/${n}.ogg`, a, b), KR = (n, a, b) => Snd.of(`packs/y_RPGsounds_Kenney/${n}.ogg`, a, b), ST = (n, a, b) => Snd.of(`packs/y_steam_hisses/steam hisses - Marker #${n}.wav`, a, b);

// the club: the moment a real one meets the ball, and a wood block for the body of the sound
const putt = (hit, block, r) => mix([B("0455", hit - 0.012, hit + 0.12).pitch(0.72 * r).lp(4200).fade(0.001, 0.08).loud(-14), 0, 0.8], [B("0466", block - 0.008, block + 0.16).pitch(0.62 * r).lp(3200).fade(0.001, 0.1).loud(-14), 0, 0.75]).fade(0.001, 0.08).loud(-16);
const plank = (s, r, f = 3000) => s.start().pitch(r).lp(f).to(0.24).fade(0.001, 0.14).loud(-17);
const FX = {
  putt1: () => putt(0.25, 0.13, 1), putt2: () => putt(3.31, 0.95, 1.04), putt3: () => putt(6.78, 1.96, 0.97),
  swing: () => mix([B("1796").hp(260).comp(0.6).start(22).pitch(1.25), 0, 0.5], [putt(6.78, 3.9, 0.86), 0.0, 1]).fade(0.001, 0.2).loud(-15), // a really hard one
  wood1: () => plank(R2("wood_04"), 1.25), wood2: () => plank(R1("wooden_03"), 1.5), wood3: () => plank(WM("wood_hit_06"), 1.05), wood4: () => plank(R1("hit_04"), 1.7),
  stone1: () => mix([BF("rock_hit_01").start().pitch(1.25).to(0.25), 0, 1], [B("2236", 0.05, 0.12).pitch(0.6), 0, 0.3]).fade(0.001, 0.14).lp(4200).loud(-17), stone2: () => mix([R2("stones_01").start().pitch(1.2).to(0.22), 0, 1], [B("2237", 0.07, 0.14).pitch(0.55), 0, 0.3]).fade(0.001, 0.14).lp(4200).loud(-17),
  iron: () => mix([R1("metal_03").start().pitch(1.1).to(0.4), 0, 0.6], [plank(R1("hit_04"), 1.5), 0, 0.7]).fade(0.001, 0.25).loud(-17),
  floor1: () => mix([R1("hit_04").start().pitch(1.25).lp(900).to(0.2), 0, 1], [B("2238", 0.07, 0.13).pitch(0.4).lp(2600), 0, 0.35]).fade(0.001, 0.1).loud(-19), floor2: () => mix([R1("hit_03").start().pitch(1.1).lp(800).to(0.2), 0, 1], [B("2239", 0.08, 0.14).pitch(0.4).lp(2600), 0, 0.35]).fade(0.001, 0.1).loud(-19),
  sand: () => mix([B("1022", 6.4, 6.8).start().lp(2600).pitch(1.2), 0, 0.5], [B("0208", 0.4, 0.8).start().lp(4000), 0, 0.8]).to(0.3).fade(0.002, 0.2).loud(-19),
  roll: () => Snd.of("packs/bowling-roll.mp3", 4.35, 8.0).pitch(1.35).hp(120).lp(1900).tame(2.2).loop(0.15, 2.1, 0.3).loud(-18), // on felt
  plank: () => Snd.of("packs/bowling-roll.mp3", 4.35, 8.0).hp(90).tame(2.6).loop(0.2, 2.9, 0.35).loud(-17), // over boards, in a cart
  // into the cup: down the wall, then it rattles on the bottom, faster and faster (a table tennis ball coming to rest, much lower)
  cup: () => mix([R1("pot_01").start().pitch(1.55).lp(3000).to(0.25).fade(0.001, 0.12), 0, 0.8], [B("2236", 3.55, 4.75).pitch(0.62).lp(3400).fade(0.002, 0.3).loud(-20), 0.075, 1], [R1("plop_02").start().pitch(0.8).lp(1800), 0.05, 0.35], [R1("pot_01").start().pitch(1.9).lp(3000).to(0.16).fade(0.001, 0.1), 0.17, 0.35]).fade(0.001, 0.2).loud(-15),
  rim: () => mix([R1("pot_01").start().pitch(2.1).to(0.12), 0, 0.7], [B("2239", 1.10, 1.17).pitch(0.5), 0, 0.6]).lp(4500).fade(0.001, 0.08).loud(-19),
  splash1: () => B("1531").start(24).to(1.7).fade(0.001, 0.8).loud(-16), splash2: () => B("1533").start(24).to(1.7).fade(0.001, 0.8).loud(-16), splash3: () => B("1534").start(24).fade(0.001, 0.5).loud(-16),
  lava: () => mix([ST(2).start(26).to(1.6).hp(500).fade(0.005, 1.1).loud(-20), 0.05, 0.9], [WA("slime_12").start().pitch(0.6), 0, 0.8], [WA("bubble_02").start().pitch(0.55), 0.22, 0.6]).fade(0.001, 0.8).loud(-16),
  drop: () => mix([R1("paper_01").start().pitch(0.8).lp(3000), 0, 0.5], [R1("hit_04").start().pitch(0.8).lp(700), 0.02, 1]).fade(0.001, 0.2).loud(-18), // off the course, into grass or leaves
  spring: () => R1("spring_05").start().pitch(1.1).to(0.5).fade(0.001, 0.3).loud(-17), boing: () => mix([R1("spring_01").start().pitch(0.9).to(0.7), 0, 0.7], [R1("hit_04").start().pitch(1.1).lp(1200), 0, 0.8]).fade(0.001, 0.4).loud(-17),
  whoosh: () => mix([B("1796").hp(200).comp(0.6).start(20).pitch(0.85), 0, 1], [B("1795").hp(200).comp(0.6).start(20).pitch(0.7), 0.12, 0.6]).fade(0.01, 0.4).loud(-18),
  fly: () => B("0572", 7.5, 8).pitch(0.55).comp(0.55).hp(160).start(18).fade(0.004, 0.25).loud(-18), // over a jump
  swirl: () => B("0507", 4, 12).hp(120).loop(0.5, 3.6, 0.6).loud(-19),
  portal: () => mix([B("2087").start(24).to(1.9).pitch(1.1), 0, 0.8], [B("1801").hp(220).comp(0.6).start(24).pitch(0.8), 0, 0.5]).fade(0.004, 0.9).loud(-18),
  pipe: () => mix([R1("pot_01").start().pitch(0.9).to(0.3), 0, 0.8], [Snd.of("packs/bowling-roll.mp3", 4.3, 5.6).pitch(1.1, 1.5).lp(1400), 0.05, 0.8]).fade(0.002, 0.5).loud(-17), out: () => R1("plop_02").start().pitch(0.9).fade(0.001, 0.08).loud(-18),
  clunk: () => mix([WM("wood_slam_01").start().pitch(0.9), 0, 0.9], [WM("wood_falling_02").start().pitch(1).to(0.4), 0.05, 0.4]).fade(0.001, 0.2).loud(-17), scoop: () => mix([WM("wood_hit_07").start().pitch(0.9), 0, 0.8], [WA("splash_01").start().pitch(1.1).to(0.6), 0.02, 0.5]).fade(0.001, 0.25).loud(-17),
  fuse: () => B("1271", 3.45, 4.4).hp(700).start(20).tame(3).fade(0.02, 0.3).loud(-21), cannon: () => mix([BG("cannon_01").start(), 0, 1], [BG("cannon_03").start().pitch(0.75), 0.01, 0.6]).to(1.8).fade(0.001, 1).loud(-13),
  geyser: () => mix([WA("splash_08").start().pitch(0.7), 0, 0.7], [ST(1).start(24).to(1.4).hp(260).fade(0.01, 0.9), 0, 0.7], [B("1520", 0, 0.9).start().pitch(0.8), 0.03, 0.5]).fade(0.002, 0.6).loud(-16),
  stone: () => mix([BF("rock_falling_02").start().pitch(0.7).to(0.8), 0, 0.8], [R1("slam_01").start().pitch(0.55), 0.05, 0.6]).lp(3200).fade(0.004, 0.35).loud(-17), // a stone plate goes down, a gate opens
  gate: () => mix([R1("wooden_02").start().pitch(0.9), 0, 1], [KR("creak2").start().to(0.35), 0.04, 0.35]).fade(0.001, 0.15).loud(-18),

  // what stands beside the courses
  mill: () => B("2768", 20, 40).hp(70).loop(0.6, 9.5, 0.8).loud(-19), brook: () => B("0823", 10, 24).hp(120).tame(2.5).loop(0.5, 7, 0.8).loud(-20), bubble: () => B("0149", 1, 10).pitch(0.55).hp(45).loop(0.5, 8, 0.8).loud(-19), creak: () => B("0539").start(20).to(1.6).pitch(0.8).lp(3000).fade(0.03, 0.5).loud(-20), rope: () => B("3426", 2, 12).start(20).to(1.8).lp(2500).pitch(0.8).fade(0.1, 0.6).loud(-21),
  press: () => mix([R1("slam_01").start().pitch(0.6), 0, 1], [BF("rock_hit_01").start().pitch(0.7), 0, 0.6]).fade(0.001, 0.3).loud(-16), thump: () => mix([WM("wood_hit_05").start().pitch(0.7), 0, 1], [WM("wood_slam_01").start().pitch(0.7), 0.01, 0.5]).fade(0.001, 0.2).loud(-17), slap: () => mix([WA("slime_04").start().pitch(0.8), 0, 0.8], [WM("wood_hit_05").start().pitch(0.6), 0, 0.8]).fade(0.001, 0.25).loud(-17),
  hiss: () => ST(3).start(24).to(0.9).hp(300).fade(0.02, 0.5).loud(-20), sweep: () => B("1796").hp(200).comp(0.5).pitch(0.65).start(22).fade(0.06, 0.4).loud(-19), wave: () => B("0267", 3, 7).pitch(0.8).fade(0.8, 1.6).loud(-18), rumble: () => Snd.of("packs/low-rumbling-176033.mp3", 5, 14).hp(32).loop(0.5, 4.2, 0.6).loud(-17),
  // now and then, far away
  rooster: () => B("0104", 1.62, 3.9).hp(700).lp(3800).fade(0.03, 0.8).loud(-20), cows: () => B("2383", 0.4, 2.8).lp(2500).fade(0.2, 0.5).loud(-20), church: () => B("3446").start().to(5).lp(2600).fade(0.01, 3).loud(-20), gull: () => B("2573", 6.0, 10.5).hp(400).lp(6000).fade(0.2, 1).loud(-20), horn: () => B("0261", 0, 4.4).fade(0.05, 1.6).lp(1200).loud(-21),
  owl: () => B("1764", 0, 1.1).start(26).lp(3000).fade(0.02, 0.2).loud(-19), chime: () => B("2687", 11.9, 13.4).start(20).fade(0.001, 0.7).loud(-20), frog: () => B("0819", 0, 4).start(24).to(2).fade(0.02, 0.4).loud(-21), piha: () => B("1762").lp(5000).fade(0.02, 0.15).loud(-22), gong: () => B("1482").start().to(3.4).pitch(0.8).lp(2200).fade(0.01, 2.4).loud(-20), stones: () => BF("rock_falling_05").start().pitch(0.8).lp(2600).fade(0.02, 0.5).loud(-21),
  // the hand and the ear
  tick: () => R1("switch_01").start().to(0.07).fade(0.001, 0.04).loud(-23), pop: () => WA("bubble_03").start(10).to(0.07).fade(0.001, 0.045).loud(-23), bad: () => mix([R1("wooden_01").start().pitch(0.8), 0, 0.8], [R1("wooden_02").start().pitch(0.65), 0.13, 0.9]).fade(0.001, 0.1).loud(-20), next: () => mix(...[0.67, 0.9].map((r, i) => [R1("bell_02").start().pitch(r).to(1.1).fade(0.002, 0.9), i * 0.16, 0.7])).lp(5000).fade(0.001, 0.4).loud(-21),
  good: () => mix(...[1, 1.26, 1.5].map((r, i) => [R1("bell_02").start().pitch(r * 0.9).to(0.8).fade(0.001, 0.6), i * 0.1, 0.7])).lp(6000).fade(0.001, 0.4).loud(-20), ace: () => mix(...[1, 1.26, 1.5, 2].map((r, i) => [R1("bell_02").start().pitch(r * 0.9).to(1).fade(0.001, 0.8), i * 0.11, 0.7]), [B("2482").start(20).fade(0.05, 1), 0.25, 0.9]).fade(0.001, 0.8).loud(-17), clap: () => B("3518", 0.3, 5.3).fade(0.15, 2.4).loud(-20)
};
const AMB = {
  muehltal: { l: 44, db: -29, of: [["bsb/2713.ogg", 90]] }, pirat: { l: 34, db: -29, of: [["bsb/0267.ogg", 4]] },
  zauber: { l: 50, db: -30, of: [["bsb/1469.ogg", 60]], hp: 150, lp: 9000 }, tempel: { l: 50, db: -30, of: [["bsb/2749.ogg", 30], ["bsb/1164.ogg", 8, -1]], hp: 150 }
};
const g = (n) => "golf/" + n, MUS = {
  muehltal1: [g("medieval-exploration.mp3"), 0, 190, 5], muehltal2: [g("wooden-inn.mp3"), 0, 190, 5], muehltal3: [g("town-theme-rpg.mp3")], muehltal4: [g("balance-0.mp3"), 0, 190, 5],
  pirat1: [g("merchants-and-sea-salt.wav")], pirat2: [g("seaside-village.flac")], pirat3: [g("down-the-river.mp3")], pirat4: [g("song-of-the-sea.ogg")],
  zauber1: [g("magic-puzzle-in-game-3.ogg"), 0, 0, 5], zauber2: [g("magic-puzzle-in-game-1.ogg"), 0, 0, 5], zauber3: [g("magic-puzzle-title.ogg"), 0, 0, 5], zauber4: [g("magic-puzzle-in-game-2.ogg"), 0, 0, 5],
  tempel1: [g("sunset-plains.mp3"), 0, 190, 6], tempel2: [g("lush-mossy-grotto.mp3"), 0, 0, 5], tempel3: [g("temple-of-harmony.ogg"), 0, 190, 6], tempel4: [g("fantasy-rising-moon.mp3"), 0, 190, 6],
  end: [g("cozy-puzzle-jingle-result.ogg"), 0, 5.6, 1.6]
};
build({ dir: require("path").join(__dirname, ".."), FX, AMB, MUS });
