// The look of each track: light, sky, water, ground, trees and landmarks. Colours only; js/world.js does the building.
(function (G) {
  'use strict';
  G.Themes = {
    harbor: {
      haze: 0xf3b48c, fog: [170, 900], sunDir: [-.62, .42, -.5], sun: [0xffdfb0, 2.3], hemi: [0xbfd8f0, 0xc98d6b, .95],
      sky: [0x2d5f92, 0xe59a86, 0xffd3a0], glow: 0xffc890, cloud: [0xfcd0c0, 0xfff7e8], stars: 0, aurora: 0,
      sea: [0x125e70, 0x43b3a6, 0xfcdcc4], wave: 1, land: [0xe8c594, 0x86ab58, 0x5f9159, 0xa98570], dust: 0xe6c08a,
      road: ['#54616d', '#5d6b77', '#4c5863', '#66747f', '#f6ecd6'], off: ['#dcae6c', '#e8bf80', '#cb9a58', '#d6a763', '#b98748'],
      stone: ['#d8c6ab', '#e0cfb5', '#d2bd9f', '#cdb797', '#e6d7bf'], bar: ['#fbf3e2', '#e4573d'], wall: ['#d9c7a8', '#8d7a62', '#2fa79b'],
      houses: 46, wallsC: [0xf7e6cb, 0xf0b69a, 0xa9d3c6, 0xf3d27f, 0xd98b75], roofs: [0xb5462f, 0x2f6f73, 0x7d3f3a], lit: 0,
      tree: 'round', trees: 260, leaf: [0x4f8a55, 0x79ad5d], tuft: [0x7d9a4c, 0x9bb35a], spire: [0x7fe3cf, 0x9fd8ef, 0xf6b7a0, 0xb8e39a], spireE: 0x2a9d8f, spires: 70,
      boats: 16, birds: 14, landmark: 'lighthouse', flags: [0xe4573d, 0xf2c14e, 0x2fa79b, 0xfbf3e2],
    },
    marsh: {
      haze: 0x26405a, fog: [90, 620], sunDir: [.5, .55, -.6], sun: [0xc9d6f5, 1.35], hemi: [0x8c98c4, 0x54604f, 1.25],
      sky: [0x0c1636, 0x24376b, 0x4a6a8a], glow: 0xb9d2ff, cloud: [0x3a4a78, 0x7f93c4], stars: 1, aurora: 0,
      sea: [0x0b2a33, 0x1f6660, 0x4a6a8a], wave: .35, land: [0x3d5a4a, 0x3f6b48, 0x2f5a4a, 0x55606a], dust: 0x6f8a5a,
      road: ['#57525c', '#645e69', '#4c4751', '#706a76', '#ffe9a8'], off: ['#4e6b3f', '#5e7d48', '#415a35', '#6b8a50', '#3a4f30'],
      stone: ['#5a5f74', '#666b82', '#525669', '#4c5063', '#70758c'], bar: ['#f3e6bd', '#7a4fb0'], wall: ['#6a6258', '#413c3a', '#ffcf6b'],
      houses: 22, wallsC: [0x6a7898, 0x77688f, 0x5f8088], roofs: [0x3a3560, 0x2b4a55, 0x54355a], lit: .9,
      tree: 'willow', trees: 210, leaf: [0x2f6b58, 0x3f8468], tuft: [0x4f8a5a, 0x76b06a], spire: [0x7fffd8, 0xffd27f, 0xb79bff], spireE: 0x2f8f8a, spires: 26,
      boats: 0, birds: 0, landmark: 'windmill', lamps: [0xffcf6b, 0xff9a6b, 0x9be8d0], ambient: { col: 0xffe28a, n: 320, size: .16, fall: -.25, drift: .8, glow: 1 }, flags: [0xffcf6b, 0xb79bff, 0x7fffd8, 0xff9a8a],
    },
    kiln: {
      haze: 0xf2cf9c, fog: [220, 1100], sunDir: [-.35, .8, .45], sun: [0xfff1d6, 2.7], hemi: [0xbfe0ff, 0xd98f55, .95],
      sky: [0x3f93cf, 0x8cc5e6, 0xf9e2b6], glow: 0xffe2a8, cloud: [0xf5e3cf, 0xffffff], stars: 0, aurora: 0,
      sea: [0xc98448, 0xe3a863, 0xf2cf9c], wave: 0, land: [0xe0a15c, 0xd18748, 0xb96a3c, 0x9c5236], dust: 0xe0a15c,
      road: ['#7a5a4c', '#866556', '#6d4f43', '#927062', '#fff0cf'], off: ['#d9924c', '#e6a55f', '#c57f3e', '#d18a46', '#ad6a34'],
      stone: ['#b96b45', '#c67a52', '#a95d3b', '#9f5637', '#d08a60'], bar: ['#fff0cf', '#2f8f9c'], wall: ['#b5623d', '#7a3b2a', '#ffd27a'],
      houses: 20, wallsC: [0xe8b98a, 0xd99a6a, 0xf0d0a4], roofs: [0x9c4a32, 0x3f8088], lit: 0,
      tree: 'cactus', trees: 150, leaf: [0x5d8f5a, 0x6fa56a], tuft: [0xb59a4c, 0xcdb25f], spire: [0xc9693f, 0xb5573a, 0xdd8450], spireE: 0x000000, spires: 60,
      boats: 0, birds: 8, landmark: 'kilns', ambient: { col: 0xffd9a0, n: 160, size: .1, fall: .3, drift: 5, glow: 0 }, flags: [0x2f8f9c, 0xffc23d, 0xfff0cf, 0xc6452f],
    },
    glacier: {
      haze: 0x9cc3da, fog: [120, 760], sunDir: [.6, .38, .5], sun: [0xe6f0ff, 1.9], hemi: [0xb8d8ff, 0x8fb0c8, 1.1],
      sky: [0x16305e, 0x4f86b0, 0xc4e2ee], glow: 0xe6f3ff, cloud: [0x9fc4dc, 0xf3fbff], stars: .7, aurora: 1,
      sea: [0x1b5a7a, 0x6fc0d6, 0xd6eef8], wave: .5, land: [0xd6e6ef, 0xf2f8fc, 0xdcebf5, 0x7f97ab], dust: 0xf4faff,
      road: ['#5c7488', '#677f94', '#52697c', '#7189a0', '#ffffff'], off: ['#eaf3f9', '#f7fcff', '#d9e7f1', '#ffffff', '#c6d9e7'],
      stone: ['#a9c3d6', '#b7cfe0', '#9bb7cc', '#93afc4', '#c6dbe9'], bar: ['#ffffff', '#d8433b'], wall: ['#86bcd8', '#4f87a8', '#ffffff'],
      houses: 18, wallsC: [0xc6452f, 0x2f5f8c, 0xe0a83c], roofs: [0xf4faff, 0xe6f1f8], lit: .35,
      tree: 'pine', trees: 260, leaf: [0x2f6a62, 0xf4faff], tuft: [0xb9d6e6, 0xe3f1f8], spire: [0xbfeaff, 0x9fd4f2, 0xe6f8ff], spireE: 0x3f8fb8, spires: 80,
      boats: 0, birds: 0, landmark: 'observatory', ambient: { col: 0xffffff, n: 900, size: .13, fall: 2.6, drift: 1.8, glow: 0 }, flags: [0xd8433b, 0xffffff, 0x2f5f8c, 0xffc23d],
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
