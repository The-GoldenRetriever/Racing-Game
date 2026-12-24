// Track data. paths: side paths, from [segment, fraction, side] to the same, m = how wide they swing. sky: floats and pearls in the air, last number is height.
// ramps: [segment, fraction, d, half width, height, 1 if it opens the gliders]. The ramp before the gap always does.
// Segments: len = straight, r + deg = corner (positive turns right), y = height at its start, w = half width.
// Two straights marked solve stretch to close the loop. Places are written [segment, fraction along it, ...].
(function (G) {
  'use strict';
  G.TrackDefs = [
    {
      id: 'harbor', name: 'Saltglass Harbor', blurb: 'Causeways, freighters and a broken bridge at sunset', theme: 'harbor', medals: [110, 117, 127], tune: 0,
      segs: [
        { id: 'front', len: 140, y: 4, w: 11 }, { id: 'turn1', r: 45, deg: 90, y: 4, w: 10 }, { id: 'climb', len: 100, y: 5, w: 9 },
        { id: 'hairpin', r: 28, deg: 120, y: 12, w: 9 }, { id: 'crest', len: 40, y: 14, w: 9 }, { id: 'sweepL', r: 35, deg: -100, y: 14, w: 9 },
        { id: 'drop', len: 60, y: 11, w: 9 }, { id: 'sweepR', r: 32, deg: 70, y: 7, w: 9 }, { id: 'hulls', len: 150, y: 6, w: 8.5 },
        { id: 'stern', r: 40, deg: 90, y: 6, w: 9 }, { id: 'leap', len: 95, y: 9, w: 9, solve: true }, { id: 'bendL', r: 45, deg: -60, y: 9, w: 9 },
        { id: 'pier', len: 30, y: 7, w: 9 }, { id: 'loopback', r: 30, deg: 150, y: 6, w: 9.5 }, { id: 'preEss', len: 30, y: 4, w: 9.5 },
        { id: 'ess1', r: 45, deg: -40, y: 4, w: 9 }, { id: 'ess2', r: 45, deg: 80, y: 4, w: 9 }, { id: 'ess3', r: 45, deg: -40, y: 4, w: 9 },
        { id: 'grid', len: 60, y: 4, w: 11, solve: true },
      ],
      walls: [
        { a: ['turn1', .02], b: ['turn1', 1, 14], side: -1, H: 8.5, kind: 'plain' },
        { a: ['hulls', .12], b: ['hulls', .9], side: 1, H: 9.5, kind: 'hull' }, { a: ['hulls', .12], b: ['stern', .95], side: -1, H: 9.5, kind: 'hull' },
      ],
      cuts: [['hairpin', 1], ['sweepL', -1], ['sweepR', 1], ['loopback', 1]],
      sand: [['climb', .5, 13, -7, 3.6], ['crest', .5, 9, 7, 3.2], ['drop', .75, 9, 6.5, 3.2], ['loopback', .5, 13, -7.5, 3.4], ['grid', .5, 12, -8, 4]],
      gap: ['leap', .38, 34],
      ramps: [['front', .62, 6, 3, 1.7, 1], ['drop', .42, -4.5, 2.8, 1.5]],
      pads: [['front', .62, 6, -9], ['climb', .35, -4], ['crest', .5, 0], ['hulls', .05, 0], ['pier', .4, 4], ['grid', .15, -5]],
      paths: [
        { a: ['climb', .41, 1], b: ['sweepL', .34, 1], m: 1.1, floats: [[.55, [0]]], pearls: [.3, .8] },
        { a: ['bendL', .61, 1], b: ['ess2', .3, 1], m: 1.1, floats: [[.5, [-2, 2]]], pearls: [.75] },
      ],
      sky: { floats: [['leap', .56, -3, 6.4], ['leap', .56, 3, 6.4]], pearls: [['front', .9, 5.5, 5.4], ['leap', .62, 0, 6]] },
      wallPads: [['turn1', .45, -1, 3], ['hulls', .4, 1, 3.4], ['hulls', .62, -1, 3.4], ['stern', .45, -1, 4.2]],
      rails: [
        { pts: [['climb', .7, 6.5, .15], ['climb', .84, 7, 1.5], ['hairpin', .02, 9.5, 2.4], ['hairpin', .3, 13.5, 2.6], ['hairpin', .7, 13.5, 2.6], ['hairpin', .98, 9.5, 2.2], ['crest', .4, 6, 1.6]] },
        { pts: [['leap', .88, -6, .15], ['bendL', .02, -7.5, 1.6], ['bendL', .3, -11, 2.4], ['bendL', .75, -11, 2.4], ['pier', .2, -8, 1.8], ['pier', .75, -5, 1.4]] },
        { line: true, a: ['preEss', .45, 6.5], b: ['grid', .1, 5], rise: 5 },
      ],
      floats: [['front', .3, [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5]], ['climb', .55, [-5.5, -2, 1.5, 5]], ['drop', .15, [-6, -2, 2, 6]], ['hulls', .52, [-5, -1.7, 1.7, 5]], ['leap', .8, [-2.5, .8, 4.1, 7.2]], ['ess2', .5, [-5.5, -2, 1.5, 5]]],
      wallFloats: [['hulls', .5, 1], ['hulls', .72, -1]],
      pearls: [['front', .75, -4], ['turn1', .5, 5], ['crest', .2, -3], ['sweepL', .5, -4], ['hulls', .25, 0], ['stern', .6, 4], ['bendL', .5, 3], ['loopback', .5, 4], ['ess1', .5, -3], ['grid', .3, 3]],
    },
    {
      id: 'marsh', name: 'Lantern Marsh', blurb: 'Quick bends through a glowing swamp at night', theme: 'marsh', medals: [107, 114, 124], tune: 1,
      segs: [
        { id: 'front', len: 110, y: 4, w: 10 }, { id: 'a', r: 40, deg: 75, y: 4, w: 9 }, { id: 'b', len: 45, y: 5, w: 9 }, { id: 'c', r: 45, deg: -80, y: 6, w: 9 },
        { id: 'd', len: 55, y: 7, w: 8.5 }, { id: 'e', r: 32, deg: 175, y: 8, w: 9.5 }, { id: 'f', len: 70, y: 6, w: 9 }, { id: 'g', r: 42, deg: -60, y: 5, w: 9 },
        { id: 'leap', len: 110, y: 6, w: 9, solve: true }, { id: 'h', r: 36, deg: 100, y: 8, w: 9 }, { id: 'boards', len: 100, y: 9, w: 8.5 },
        { id: 'i', r: 40, deg: -50, y: 8, w: 9 }, { id: 'j', len: 35, y: 7, w: 9 }, { id: 'k', r: 34, deg: 110, y: 6, w: 9 }, { id: 'l', len: 60, y: 5, w: 9, solve: true },
        { id: 'm', r: 38, deg: 90, y: 4, w: 9.5 }, { id: 'grid', len: 75, y: 4, w: 10 },
      ],
      walls: [{ a: ['c', .1], b: ['c', 1, 8], side: 1, H: 8, kind: 'plain' }, { a: ['boards', .1], b: ['boards', .9], side: -1, H: 9, kind: 'rock' }, { a: ['l', .78], b: ['m', 1, 6], side: -1, H: 8, kind: 'plain' }],
      cuts: [['a', 1], ['e', 1], ['g', -1], ['h', 1], ['k', 1]],
      sand: [['b', .5, 10, 6.5, 3.2], ['f', .4, 11, -6.5, 3.4], ['boards', .55, 10, 6, 3], ['j', .5, 9, -6.5, 3], ['grid', .4, 11, 7.5, 3.4]],
      gap: ['leap', .38, 34], ramps: [['d', .3, 5, 2.6, 1.5], ['front', .55, -6, 3, 1.7, 1]],
      paths: [
        { a: ['i', .82, 1], b: ['l', .24, 1], m: .9, pads: [[.68, 0]], floats: [[.45, [-2, 2]]], pearls: [.25, .8] },
        { a: ['l', .61, 1], b: ['grid', .85, 1], m: .7, pads: [[.44, 0], [.87, 0]], floats: [[.36, [-3, 3]]], pearls: [.2, .7] },
      ],
      sky: { floats: [['leap', .56, -3, 6.4], ['leap', .56, 3, 6.4]], pearls: [['front', .86, -5.5, 5.4], ['leap', .62, 0, 6]] },
      pads: [['front', .55, -6, -9], ['b', .3, -3], ['f', .75, 3], ['h', .5, 4], ['boards', .2, 3], ['l', .5, 0], ['grid', .6, -4]],
      wallPads: [['c', .5, 1, 3.2], ['boards', .5, -1, 3.6], ['m', .45, -1, 3.4]],
      rails: [
        { pts: [['d', .6, 6.2, .15], ['d', .9, 7, 1.6], ['e', .08, 10.5, 2.4], ['e', .35, 15, 2.8], ['e', .65, 15, 2.8], ['e', .95, 9.5, 2.2], ['f', .25, 5.5, 1.5]] },
        { pts: [['boards', .72, 5.5, .15], ['boards', .95, 7, 1.7], ['i', .5, 9.5, 2.4], ['j', .5, 8, 2.2], ['k', .15, 9.5, 2.2], ['k', .45, 11, 2], ['k', .7, 6.5, 1.5]] },
      ],
      floats: [['front', .3, [-6, -3, 0, 3, 6]], ['d', .12, [-5.5, -2, 1.5, 5]], ['f', .55, [-5, -1.7, 1.7, 5]], ['leap', .06, [-5.5, -2, 1.5, 5]], ['i', .5, [-5, -1.7, 1.7, 5]], ['grid', .15, [-6, -2.5, 1, 4.5]]],
      wallFloats: [['c', .55, 1], ['boards', .35, -1]],
      pearls: [['front', .75, 4], ['a', .5, 4], ['c', .5, -4], ['e', .5, 4], ['g', .5, -4], ['leap', .8, 0], ['h', .5, -3], ['boards', .4, 0], ['k', .5, -4], ['m', .5, 4]],
    },
    {
      id: 'kiln', name: 'Kiln Canyon', blurb: 'Long, fast straights under the smoking kilns', theme: 'kiln', medals: [121, 128, 138], tune: 2,
      segs: [
        { id: 'front', len: 205, y: 5, w: 11 }, { id: 'a', r: 55, deg: 80, y: 5, w: 10.5 }, { id: 'b', len: 130, y: 8, w: 10, solve: true }, { id: 'c', r: 30, deg: 170, y: 14, w: 10 },
        { id: 'd', len: 70, y: 12, w: 9.5 }, { id: 'e', r: 45, deg: -110, y: 10, w: 9.5 }, { id: 'canyon', len: 170, y: 6, w: 9 }, { id: 'f', r: 48, deg: 55, y: 5, w: 9.5 },
        { id: 'leap', len: 130, y: 7, w: 10, solve: true }, { id: 'g', r: 38, deg: 95, y: 10, w: 10 }, { id: 'h', len: 60, y: 8, w: 9.5 }, { id: 'i', r: 50, deg: -50, y: 7, w: 9.5 },
        { id: 'j', len: 40, y: 6, w: 9.5 }, { id: 'k', r: 42, deg: 120, y: 5, w: 10 }, { id: 'grid', len: 130, y: 5, w: 11 },
      ],
      walls: [{ a: ['a', .05], b: ['a', 1, 10], side: -1, H: 9, kind: 'plain' }, { a: ['canyon', .1], b: ['canyon', .92], side: -1, H: 11, kind: 'rock' }, { a: ['canyon', .1], b: ['canyon', .92], side: 1, H: 11, kind: 'rock' }],
      cuts: [['c', 1], ['e', -1], ['g', 1], ['k', 1]],
      sand: [['b', .45, 14, -7, 3.6], ['d', .5, 11, 7, 3.2], ['f', .5, 12, -6.5, 3.2], ['h', .5, 11, -6.5, 3.4], ['grid', .5, 13, -8, 3.6]],
      gap: ['leap', .42, 38], ramps: [['front', .6, 5, 3, 1.8, 1], ['b', .75, -5, 2.8, 1.5]],
      pads: [['front', .6, 5, -9], ['b', .2, 3], ['d', .7, -3], ['canyon', .04, 0], ['canyon', .5, 0], ['h', .35, 3], ['grid', .2, 4]],
      paths: [
        { a: ['front', .79, 1], b: ['b', .36, 1], m: .7, pads: [[.46, 0], [.88, 0]], floats: [[.36, [-3, 3]]], pearls: [.2, .7] },
        { a: ['i', .96, 1], b: ['grid', .19, 1], m: 1.1, pads: [[.7, 0]], floats: [[.5, [-2, 2]]], pearls: [.25, .8] },
      ],
      sky: { floats: [['leap', .6, -3, 6.4], ['leap', .6, 3, 6.4]], pearls: [['front', .78, 5, 5.6], ['leap', .67, 0, 6]] },
      wallPads: [['a', .5, -1, 3.4], ['canyon', .35, 1, 3.8], ['canyon', .35, -1, 3.8], ['canyon', .7, 1, 5], ['canyon', .7, -1, 5]],
      rails: [
        { pts: [['b', .86, 7, .15], ['b', .97, 8, 1.6], ['c', .12, 11.5, 2.4], ['c', .4, 15.5, 2.8], ['c', .65, 15.5, 2.8], ['c', .95, 10, 2.2], ['d', .25, 6, 1.5]] },
        { line: true, over: true, a: ['h', .55, 5.5], b: ['j', .9, 5], rise: 2.9 },
      ],
      floats: [['front', .3, [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5]], ['b', .55, [-3, 0, 3, 6]], ['e', .3, [-5.5, -2, 1.5, 5]], ['canyon', .62, [-5.5, -1.9, 1.9, 5.5]], ['leap', .06, [-6, -2, 2, 6]], ['h', .12, [-5.5, -2, 1.5, 5]]],
      wallFloats: [['canyon', .5, 1], ['canyon', .5, -1]],
      pearls: [['front', .8, -5], ['a', .5, 5], ['b', .3, 0], ['c', .5, 4], ['e', .6, -4], ['canyon', .25, 0], ['canyon', .8, 0], ['leap', .85, 0], ['g', .5, 4], ['k', .5, 5]],
    },
    {
      id: 'glacier', name: 'Whitecap Glacier', blurb: 'Steep switchbacks under the northern lights', theme: 'glacier', medals: [105, 112, 122], tune: 3,
      segs: [
        { id: 'front', len: 100, y: 5, w: 10 }, { id: 'a', r: 34, deg: 110, y: 6, w: 9 }, { id: 'b', len: 75, y: 9, w: 9 }, { id: 'c', r: 28, deg: -160, y: 14, w: 9.5 },
        { id: 'd', len: 80, y: 18, w: 9 }, { id: 'e', r: 28, deg: 165, y: 22, w: 9.5 }, { id: 'ridge', len: 110, y: 25, w: 8.5 }, { id: 'f', r: 50, deg: 65, y: 25, w: 9 },
        { id: 'leap', len: 130, y: 24, w: 9.5, solve: true }, { id: 'g', r: 40, deg: 90, y: 17, w: 9 }, { id: 'h', len: 70, y: 13, w: 9, solve: true }, { id: 'i', r: 40, deg: -60, y: 9, w: 9 },
        { id: 'j', len: 40, y: 7, w: 9 }, { id: 'k', r: 34, deg: 150, y: 6, w: 9.5 }, { id: 'grid', len: 80, y: 5, w: 10 },
      ],
      walls: [{ a: ['a', .05], b: ['a', 1, 6], side: -1, H: 8, kind: 'plain' }, { a: ['ridge', .1], b: ['ridge', .88], side: -1, H: 10, kind: 'rock' }, { a: ['g', .05], b: ['g', 1, 10], side: -1, H: 9, kind: 'plain' }],
      cuts: [['c', -1], ['e', 1], ['i', -1], ['k', 1]],
      sand: [['b', .5, 11, 6.5, 3.2], ['d', .4, 11, -6.5, 3.2], ['ridge', .5, 11, 6, 3], ['h', .5, 11, 6.5, 3.2], ['grid', .45, 11, -7, 3.6]],
      gap: ['leap', .3, 52], ramps: [['front', .55, 5.5, 2.6, 1.5], ['h', .24, 4.5, 3, 1.7, 1]],
      paths: [
        { a: ['front', .48, 1], b: ['b', .49, 1], m: 1.1, pads: [[.7, 0]], floats: [[.5, [-2, 2]]], pearls: [.25, .82] },
        { a: ['leap', .75, 1], b: ['h', .61, 1], m: .9, pads: [[.58, 0]], floats: [[.45, [-2, 2]]], pearls: [.25, .8] },
      ],
      sky: { floats: [['leap', .47, -3, 7], ['leap', .47, 3, 7]], pearls: [['leap', .56, 0, 6], ['h', .62, 4.5, 5.4]] },
      pads: [['front', .55, 5.5, -9], ['b', .25, -3], ['d', .75, 3], ['ridge', .05, 0], ['leap', .84, -3], ['j', .5, 0], ['grid', .15, 3]],
      wallPads: [['a', .5, -1, 3.2], ['ridge', .5, -1, 3.6], ['g', .5, -1, 3.8]],
      rails: [
        { pts: [['b', .7, -6.3, .15], ['b', .92, -7.5, 1.6], ['c', .1, -10.5, 2.4], ['c', .4, -14, 2.8], ['c', .65, -14, 2.8], ['c', .95, -9.5, 2.2], ['d', .2, -5.5, 1.5]] },
        { pts: [['h', .62, -6, .15], ['h', .9, -7.5, 1.7], ['i', .3, -11, 2.4], ['i', .75, -11, 2.4], ['j', .3, -7.5, 1.8], ['j', .85, -5, 1.4]] },
      ],
      floats: [['front', .3, [-6, -3, 0, 3, 6]], ['b', .15, [-5.5, -2, 1.5, 5]], ['d', .15, [-5, -1.7, 1.7, 5]], ['ridge', .25, [-5, -1.7, 1.7, 5]], ['leap', .9, [-6, -2, 2, 6]], ['i', .5, [-5, -1.7, 1.7, 5]]],
      wallFloats: [['ridge', .4, -1], ['g', .55, -1]],
      pearls: [['front', .8, -4], ['a', .5, 4], ['c', .5, -4], ['d', .9, 0], ['e', .5, 4], ['ridge', .7, 0], ['f', .5, 4], ['g', .5, 4], ['i', .5, 4], ['k', .5, 4]],
    },
  ];
})(typeof window !== 'undefined' ? window : globalThis);
