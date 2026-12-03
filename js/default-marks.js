/* ============================================================
   Default facial markings programmatically extracted from
   reference portrait & adapted to Studio tiger face landmarks
   ============================================================ */

import { cloneMark } from './geometry.js';

export const DEFAULT_MARKS = [
  {
    // forehead-wang (56 nodes)
    id: 'm1',
    groupId: 'forehead',
    mirrored: false,
    nodes: [
      { x: 319.9, y: 244.2, hIn: { x: -2.6, y: -0.6 }, hOut: { x: 2.8, y: -0.5 }, smooth: false, straight: false },
      { x: 328.6, y: 242.5, hIn: { x: -2.5, y: -1.5 }, hOut: { x: -1.7, y: 2.4 }, smooth: false, straight: false },
      { x: 325.0, y: 250.0, hIn: { x: 0.1, y: -2.4 }, hOut: { x: 7.6, y: -0.9 }, smooth: false, straight: false },
      { x: 359.4, y: 244.9, hIn: { x: -6.2, y: -0.3 }, hOut: { x: 6.6, y: 0.3 }, smooth: true, straight: false },
      { x: 377.6, y: 250.3, hIn: { x: -5.9, y: -1.8 }, hOut: { x: 3.1, y: 1.0 }, smooth: true, straight: false },
      { x: 387.4, y: 254.5, hIn: { x: -2.4, y: -2.1 }, hOut: { x: -0.0, y: 0.0 }, smooth: false, straight: false },
      { x: 385.6, y: 255.6, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: true },
      { x: 368.3, y: 252.4, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: true },
      { x: 353.1, y: 250.5, hIn: { x: 0.0, y: 0.0 }, hOut: { x: -5.0, y: 0.3 }, smooth: false, straight: false },
      { x: 325.5, y: 255.4, hIn: { x: 2.7, y: -1.5 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: false },
      { x: 328.0, y: 262.6, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: true },
      { x: 356.0, y: 258.1, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 4.4, y: 0.2 }, smooth: false, straight: false },
      { x: 386.8, y: 269.3, hIn: { x: -2.6, y: -2.4 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: false },
      { x: 385.9, y: 270.2, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: true },
      { x: 371.0, y: 267.8, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: true },
      { x: 353.8, y: 264.7, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: true },
      { x: 328.5, y: 267.7, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: true },
      { x: 324.4, y: 275.0, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: true },
      { x: 344.2, y: 281.5, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: true },
      { x: 357.4, y: 273.2, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 2.6, y: 1.1 }, smooth: false, straight: false },
      { x: 360.3, y: 277.2, hIn: { x: -0.1, y: -1.9 }, hOut: { x: -0.0, y: -0.0 }, smooth: false, straight: false },
      { x: 360.8, y: 279.3, hIn: { x: 0.0, y: 0.0 }, hOut: { x: -1.7, y: 4.4 }, smooth: false, straight: false },
      { x: 348.9, y: 288.4, hIn: { x: 4.2, y: -3.1 }, hOut: { x: 0.0, y: -0.0 }, smooth: false, straight: false },
      { x: 341.2, y: 293.4, hIn: { x: 0.0, y: 0.0 }, hOut: { x: -4.0, y: 1.9 }, smooth: false, straight: false },
      { x: 336.2, y: 293.4, hIn: { x: 3.8, y: -1.9 }, hOut: { x: -1.6, y: -1.5 }, smooth: false, straight: false },
      { x: 341.5, y: 285.1, hIn: { x: -1.9, y: 1.6 }, hOut: { x: -2.1, y: -2.2 }, smooth: false, straight: false },
      { x: 324.2, y: 282.0, hIn: { x: 3.9, y: -0.2 }, hOut: { x: -0.7, y: 2.2 }, smooth: false, straight: false },
      { x: 321.8, y: 289.5, hIn: { x: 1.8, y: -1.5 }, hOut: { x: 0.0, y: -0.0 }, smooth: false, straight: false },
      { x: 319.8, y: 286.9, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: true },
      { x: 318.2, y: 289.4, hIn: { x: 0.0, y: 0.0 }, hOut: { x: -1.8, y: -1.1 }, smooth: false, straight: false },
      { x: 315.9, y: 282.1, hIn: { x: 0.2, y: 2.0 }, hOut: { x: -4.6, y: -0.4 }, smooth: false, straight: false },
      { x: 298.5, y: 285.0, hIn: { x: 3.0, y: -2.5 }, hOut: { x: -0.0, y: 0.0 }, smooth: false, straight: false },
      { x: 304.6, y: 292.1, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: true },
      { x: 303.5, y: 293.5, hIn: { x: 0.0, y: 0.0 }, hOut: { x: -3.3, y: -2.3 }, smooth: false, straight: false },
      { x: 298.9, y: 293.5, hIn: { x: 4.0, y: 1.9 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: false },
      { x: 283.3, y: 283.9, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: true },
      { x: 279.2, y: 279.5, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 0.1, y: -2.4 }, smooth: false, straight: false },
      { x: 282.5, y: 273.2, hIn: { x: -3.0, y: 1.4 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: false },
      { x: 295.7, y: 281.5, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: true },
      { x: 315.4, y: 275.1, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: true },
      { x: 311.6, y: 267.7, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: true },
      { x: 286.4, y: 264.7, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: true },
      { x: 271.2, y: 267.4, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: true },
      { x: 254.2, y: 270.2, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: true },
      { x: 253.2, y: 269.5, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 2.2, y: -2.7 }, smooth: false, straight: false },
      { x: 283.8, y: 258.1, hIn: { x: -5.0, y: 0.7 }, hOut: { x: -0.0, y: -0.0 }, smooth: false, straight: false },
      { x: 311.8, y: 262.6, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: true },
      { x: 314.6, y: 255.5, hIn: { x: 0.0, y: 0.0 }, hOut: { x: -1.9, y: -1.4 }, smooth: false, straight: false },
      { x: 286.5, y: 250.5, hIn: { x: 4.5, y: 0.3 }, hOut: { x: 0.0, y: -0.0 }, smooth: false, straight: false },
      { x: 271.4, y: 252.4, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: true },
      { x: 254.1, y: 255.6, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: true },
      { x: 252.6, y: 254.7, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 2.1, y: -2.2 }, smooth: false, straight: false },
      { x: 262.2, y: 250.4, hIn: { x: -3.2, y: 1.0 }, hOut: { x: 6.3, y: -1.9 }, smooth: true, straight: false },
      { x: 281.0, y: 244.9, hIn: { x: -7.0, y: 0.6 }, hOut: { x: 7.2, y: -0.6 }, smooth: true, straight: false },
      { x: 315.4, y: 249.9, hIn: { x: -8.6, y: 0.2 }, hOut: { x: -0.8, y: -2.4 }, smooth: false, straight: false },
      { x: 311.4, y: 242.6, hIn: { x: 1.8, y: 2.2 }, hOut: { x: 2.2, y: -1.8 }, smooth: false, straight: false }
    ]
  },
  {
    // brow-teardrop (4 nodes)
    id: 'm2',
    groupId: 'forehead',
    mirrored: true,
    nodes: [
      { x: 353.1, y: 296.2, hIn: { x: -2.7, y: 0.2 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: false },
      { x: 354.5, y: 297.9, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 1.3, y: 4.7 }, smooth: false, straight: false },
      { x: 342.7, y: 317.7, hIn: { x: 3.6, y: -2.6 }, hOut: { x: -0.7, y: -3.3 }, smooth: false, straight: false },
      { x: 347.0, y: 300.0, hIn: { x: -2.1, y: 3.0 }, hOut: { x: 1.6, y: -2.2 }, smooth: true, straight: false }
    ]
  },
  {
    // left-undereye (10 nodes)
    id: 'm3',
    groupId: 'brow',
    mirrored: false,
    nodes: [
      { x: 184.3, y: 334.9, hIn: { x: -2.4, y: 2.7 }, hOut: { x: 3.3, y: 2.4 }, smooth: false, straight: false },
      { x: 191.0, y: 349.0, hIn: { x: -1.8, y: -4.1 }, hOut: { x: 1.0, y: 2.2 }, smooth: true, straight: false },
      { x: 194.2, y: 354.2, hIn: { x: -0.2, y: -2.3 }, hOut: { x: 2.5, y: 1.5 }, smooth: false, straight: false },
      { x: 199.4, y: 360.1, hIn: { x: -1.9, y: -1.9 }, hOut: { x: 0.0, y: -0.0 }, smooth: false, straight: false },
      { x: 202.1, y: 361.5, hIn: { x: 0, y: 0 }, hOut: { x: 0, y: 0 }, smooth: false, straight: true },
      { x: 210.9, y: 369.4, hIn: { x: 0.0, y: 0.0 }, hOut: { x: -4.3, y: 4.2 }, smooth: false, straight: false },
      { x: 195.4, y: 367.3, hIn: { x: 4.7, y: 1.6 }, hOut: { x: -3.9, y: -1.4 }, smooth: true, straight: false },
      { x: 182.7, y: 359.5, hIn: { x: 2.1, y: 4.4 }, hOut: { x: -1.8, y: -3.6 }, smooth: true, straight: false },
      { x: 181.9, y: 340.3, hIn: { x: -1.6, y: 3.5 }, hOut: { x: -0.0, y: -0.0 }, smooth: false, straight: false },
      { x: 183.7, y: 337.9, hIn: { x: 0.0, y: 0.0 }, hOut: { x: -0.0, y: -2.1 }, smooth: false, straight: false }
    ]
  },
  {
    // right-eye-scar (8 nodes)
    id: 'm4',
    groupId: 'brow',
    mirrored: false,
    nodes: [
      { x: 414.9, y: 355.1, hIn: { x: -2.2, y: 0.5 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: false },
      { x: 417.3, y: 357.0, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 2.5, y: 6.6 }, smooth: false, straight: false },
      { x: 419.0, y: 387.2, hIn: { x: 0, y: 0 }, hOut: { x: 0, y: 0 }, smooth: false, straight: true },
      { x: 417.3, y: 389.1, hIn: { x: 0.0, y: 0.0 }, hOut: { x: -2.1, y: -1.7 }, smooth: false, straight: false },
      { x: 412.0, y: 374.9, hIn: { x: -1.9, y: 1.8 }, hOut: { x: -3.8, y: -0.9 }, smooth: false, straight: false },
      { x: 405.5, y: 365.8, hIn: { x: 1.3, y: 3.2 }, hOut: { x: -0.0, y: 0.0 }, smooth: false, straight: false },
      { x: 399.9, y: 358.8, hIn: { x: 0, y: 0 }, hOut: { x: 0, y: 0 }, smooth: false, straight: true },
      { x: 401.5, y: 356.8, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 0.9, y: -0.4 }, smooth: false, straight: false }
    ]
  },
  {
    // left-midcheek (14 nodes)
    id: 'm5',
    groupId: 'cheek',
    mirrored: false,
    nodes: [
      { x: 163.5, y: 335.8, hIn: { x: -5.8, y: 5.8 }, hOut: { x: 4.6, y: 3.4 }, smooth: false, straight: false },
      { x: 166.3, y: 353.0, hIn: { x: -1.3, y: -3.9 }, hOut: { x: -0.0, y: 0.0 }, smooth: false, straight: false },
      { x: 170.9, y: 370.1, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 5.1, y: 11.6 }, smooth: false, straight: false },
      { x: 194.7, y: 394.0, hIn: { x: -10.1, y: -6.8 }, hOut: { x: 2.3, y: 1.5 }, smooth: true, straight: false },
      { x: 201.4, y: 397.4, hIn: { x: -2.8, y: -3.0 }, hOut: { x: -0.9, y: 2.9 }, smooth: false, straight: false },
      { x: 196.2, y: 404.4, hIn: { x: 1.2, y: -2.7 }, hOut: { x: -2.6, y: 6.1 }, smooth: true, straight: false },
      { x: 189.4, y: 424.4, hIn: { x: 1.1, y: -7.0 }, hOut: { x: -0.7, y: 4.2 }, smooth: true, straight: false },
      { x: 186.3, y: 438.8, hIn: { x: 3.3, y: -2.8 }, hOut: { x: -8.8, y: -8.8 }, smooth: false, straight: false },
      { x: 178.1, y: 404.6, hIn: { x: 3.3, y: 10.2 }, hOut: { x: -0.0, y: 0.0 }, smooth: false, straight: false },
      { x: 174.9, y: 401.4, hIn: { x: 0.0, y: 0.0 }, hOut: { x: -3.1, y: 4.1 }, smooth: false, straight: false },
      { x: 167.6, y: 416.8, hIn: { x: 4.1, y: -2.6 }, hOut: { x: -6.5, y: -6.5 }, smooth: false, straight: false },
      { x: 164.3, y: 388.1, hIn: { x: 1.2, y: 8.0 }, hOut: { x: 0.0, y: -0.0 }, smooth: false, straight: false },
      { x: 160.5, y: 377.2, hIn: { x: 0, y: 0 }, hOut: { x: 0, y: 0 }, smooth: false, straight: true },
      { x: 157.0, y: 382.8, hIn: { x: 0.0, y: 0.0 }, hOut: { x: -7.0, y: -6.9 }, smooth: false, straight: false }
    ]
  },
  {
    // right-midcheek (26 nodes)
    id: 'm6',
    groupId: 'cheek',
    mirrored: false,
    nodes: [
      { x: 476.1, y: 334.5, hIn: { x: -3.2, y: 3.4 }, hOut: { x: 3.4, y: 2.5 }, smooth: false, straight: false },
      { x: 480.4, y: 344.2, hIn: { x: -1.4, y: -3.4 }, hOut: { x: 3.1, y: 7.8 }, smooth: true, straight: false },
      { x: 483.0, y: 381.5, hIn: { x: 6.9, y: -6.9 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: false },
      { x: 479.6, y: 376.7, hIn: { x: 0.0, y: 0.0 }, hOut: { x: -1.7, y: 8.5 }, smooth: false, straight: false },
      { x: 469.2, y: 397.2, hIn: { x: 4.4, y: -7.0 }, hOut: { x: 0.5, y: 3.4 }, smooth: false, straight: false },
      { x: 468.0, y: 407.6, hIn: { x: 2.2, y: -2.7 }, hOut: { x: -2.3, y: -1.9 }, smooth: false, straight: false },
      { x: 462.0, y: 401.9, hIn: { x: 2.4, y: 0.9 }, hOut: { x: -2.0, y: 3.9 }, smooth: false, straight: false },
      { x: 461.1, y: 415.2, hIn: { x: 0.6, y: -4.4 }, hOut: { x: -0.9, y: 6.6 }, smooth: true, straight: false },
      { x: 452.7, y: 443.9, hIn: { x: 5.5, y: -3.8 }, hOut: { x: -2.1, y: -2.4 }, smooth: false, straight: false },
      { x: 449.7, y: 427.9, hIn: { x: 0.9, y: 3.9 }, hOut: { x: -0.0, y: -0.0 }, smooth: false, straight: false },
      { x: 445.1, y: 407.2, hIn: { x: 0, y: 0 }, hOut: { x: 0, y: 0 }, smooth: false, straight: true },
      { x: 439.3, y: 397.7, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 1.9, y: -2.5 }, smooth: false, straight: false },
      { x: 446.4, y: 393.1, hIn: { x: -2.8, y: 1.1 }, hOut: { x: 0.0, y: -8.5 }, smooth: false, straight: false },
      { x: 441.2, y: 369.4, hIn: { x: 2.6, y: 7.7 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: false },
      { x: 431.6, y: 372.3, hIn: { x: 0.0, y: 0.0 }, hOut: { x: -2.6, y: -0.2 }, smooth: false, straight: false },
      { x: 428.7, y: 372.4, hIn: { x: 2.7, y: -1.9 }, hOut: { x: -3.0, y: -3.0 }, smooth: false, straight: false },
      { x: 432.7, y: 368.7, hIn: { x: -1.8, y: -1.8 }, hOut: { x: -1.8, y: -2.2 }, smooth: false, straight: false },
      { x: 437.9, y: 361.7, hIn: { x: -2.0, y: 2.0 }, hOut: { x: -0.0, y: -0.0 }, smooth: false, straight: false },
      { x: 434.8, y: 357.8, hIn: { x: 0, y: 0 }, hOut: { x: 0, y: 0 }, smooth: false, straight: true },
      { x: 443.8, y: 347.3, hIn: { x: 0, y: 0 }, hOut: { x: 0, y: 0 }, smooth: false, straight: true },
      { x: 446.7, y: 351.8, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 3.7, y: -4.7 }, smooth: false, straight: false },
      { x: 456.2, y: 335.0, hIn: { x: -3.2, y: 3.0 }, hOut: { x: 1.9, y: 2.2 }, smooth: false, straight: false },
      { x: 458.1, y: 348.6, hIn: { x: 1.9, y: -2.6 }, hOut: { x: 0.1, y: 6.1 }, smooth: false, straight: false },
      { x: 455.4, y: 362.0, hIn: { x: 4.9, y: -6.0 }, hOut: { x: -0.4, y: 9.3 }, smooth: false, straight: false },
      { x: 452.2, y: 389.0, hIn: { x: 1.0, y: -8.7 }, hOut: { x: 14.5, y: -6.1 }, smooth: false, straight: false },
      { x: 473.7, y: 351.3, hIn: { x: -2.1, y: 14.1 }, hOut: { x: 0.7, y: -4.7 }, smooth: true, straight: false }
    ]
  },
  {
    // cheek-lightning (36 nodes)
    id: 'm7',
    groupId: 'cheek',
    mirrored: true,
    nodes: [
      { x: 481.9, y: 306.5, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 10.0, y: 3.9 }, smooth: false, straight: false },
      { x: 514.6, y: 341.7, hIn: { x: -9.1, y: -7.8 }, hOut: { x: 3.5, y: 3.1 }, smooth: true, straight: false },
      { x: 529.6, y: 354.9, hIn: { x: -1.3, y: -3.4 }, hOut: { x: -2.5, y: 2.8 }, smooth: false, straight: false },
      { x: 512.0, y: 359.7, hIn: { x: 4.1, y: -0.3 }, hOut: { x: 1.5, y: 7.5 }, smooth: false, straight: false },
      { x: 522.8, y: 382.1, hIn: { x: -4.2, y: -6.4 }, hOut: { x: -0.0, y: -0.0 }, smooth: false, straight: false },
      { x: 532.2, y: 392.6, hIn: { x: 0.0, y: 0.0 }, hOut: { x: -3.0, y: 3.4 }, smooth: false, straight: false },
      { x: 517.2, y: 392.4, hIn: { x: 4.1, y: -0.7 }, hOut: { x: 0.1, y: 11.2 }, smooth: false, straight: false },
      { x: 532.1, y: 419.5, hIn: { x: -7.2, y: -7.5 }, hOut: { x: -4.6, y: 4.3 }, smooth: false, straight: false },
      { x: 510.2, y: 422.3, hIn: { x: 6.1, y: -1.1 }, hOut: { x: -0.0, y: 0.0 }, smooth: false, straight: false },
      { x: 517.6, y: 437.6, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 2.7, y: 7.8 }, smooth: false, straight: false },
      { x: 523.4, y: 461.1, hIn: { x: -1.5, y: -8.1 }, hOut: { x: 0.5, y: 2.7 }, smooth: true, straight: false },
      { x: 523.4, y: 468.8, hIn: { x: 1.8, y: -2.2 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: false },
      { x: 514.2, y: 466.3, hIn: { x: 0.0, y: 0.0 }, hOut: { x: -7.6, y: -1.7 }, smooth: false, straight: false },
      { x: 489.7, y: 467.9, hIn: { x: 6.8, y: -3.5 }, hOut: { x: 1.8, y: 6.3 }, smooth: false, straight: false },
      { x: 491.7, y: 503.8, hIn: { x: 5.5, y: -4.4 }, hOut: { x: -7.2, y: -5.1 }, smooth: false, straight: false },
      { x: 461.4, y: 490.8, hIn: { x: 8.8, y: -0.1 }, hOut: { x: -3.3, y: 12.5 }, smooth: false, straight: false },
      { x: 449.2, y: 529.7, hIn: { x: 9.1, y: -10.4 }, hOut: { x: -5.8, y: -3.8 }, smooth: false, straight: false },
      { x: 434.0, y: 514.2, hIn: { x: 7.5, y: 2.4 }, hOut: { x: -0.0, y: -0.0 }, smooth: false, straight: false },
      { x: 421.0, y: 523.4, hIn: { x: 0, y: 0 }, hOut: { x: 0, y: 0 }, smooth: false, straight: true },
      { x: 419.2, y: 521.4, hIn: { x: 0.0, y: 0.0 }, hOut: { x: -0.1, y: -1.5 }, smooth: false, straight: false },
      { x: 432.8, y: 498.1, hIn: { x: -1.7, y: 1.3 }, hOut: { x: 4.7, y: 0.6 }, smooth: false, straight: false },
      { x: 444.4, y: 506.4, hIn: { x: -3.4, y: -3.1 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: false },
      { x: 449.8, y: 480.7, hIn: { x: 0, y: 0 }, hOut: { x: 0, y: 0 }, smooth: false, straight: true },
      { x: 451.8, y: 466.1, hIn: { x: 0, y: 0 }, hOut: { x: 0, y: 0 }, smooth: false, straight: true },
      { x: 453.5, y: 464.3, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 8.3, y: 3.0 }, smooth: false, straight: false },
      { x: 474.9, y: 479.0, hIn: { x: -7.3, y: -3.4 }, hOut: { x: 2.1, y: -11.1 }, smooth: false, straight: false },
      { x: 472.0, y: 446.6, hIn: { x: 0.8, y: 10.8 }, hOut: { x: 5.1, y: -5.1 }, smooth: false, straight: false },
      { x: 495.9, y: 448.5, hIn: { x: -5.8, y: -1.2 }, hOut: { x: 1.2, y: -14.0 }, smooth: false, straight: false },
      { x: 483.3, y: 408.0, hIn: { x: 4.3, y: 12.6 }, hOut: { x: 4.1, y: -4.5 }, smooth: false, straight: false },
      { x: 503.9, y: 405.9, hIn: { x: -5.6, y: 0.7 }, hOut: { x: 0.4, y: -10.0 }, smooth: false, straight: false },
      { x: 496.2, y: 374.2, hIn: { x: 3.3, y: 9.3 }, hOut: { x: 0.0, y: -0.0 }, smooth: false, straight: false },
      { x: 494.0, y: 368.1, hIn: { x: 0, y: 0 }, hOut: { x: 0, y: 0 }, smooth: false, straight: true },
      { x: 495.6, y: 366.2, hIn: { x: 0, y: 0 }, hOut: { x: 0, y: 0 }, smooth: false, straight: true },
      { x: 501.8, y: 368.7, hIn: { x: 0.0, y: 0.0 }, hOut: { x: -4.0, y: -15.4 }, smooth: false, straight: false },
      { x: 487.1, y: 322.8, hIn: { x: 7.1, y: 14.3 }, hOut: { x: -0.0, y: 0.0 }, smooth: false, straight: false },
      { x: 480.5, y: 308.5, hIn: { x: 0, y: 0 }, hOut: { x: 0, y: 0 }, smooth: false, straight: true }
    ]
  },
  {
    // neck-lightning (26 nodes)
    id: 'm8',
    groupId: 'jaw',
    mirrored: true,
    nodes: [
      { x: 521.4, y: 512.0, hIn: { x: -1.0, y: 5.2 }, hOut: { x: 8.3, y: -1.2 }, smooth: false, straight: false },
      { x: 537.8, y: 524.7, hIn: { x: -5.5, y: -3.9 }, hOut: { x: 0.0, y: -0.0 }, smooth: false, straight: false },
      { x: 550.0, y: 531.5, hIn: { x: 0.0, y: 0.0 }, hOut: { x: -4.3, y: 5.2 }, smooth: false, straight: false },
      { x: 531.7, y: 536.8, hIn: { x: 6.1, y: -0.9 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: false },
      { x: 536.1, y: 543.0, hIn: { x: 0.0, y: 0.0 }, hOut: { x: -2.2, y: 1.8 }, smooth: false, straight: false },
      { x: 529.0, y: 545.5, hIn: { x: 2.5, y: -0.9 }, hOut: { x: -2.8, y: 0.9 }, smooth: true, straight: false },
      { x: 522.3, y: 554.3, hIn: { x: 0.8, y: -2.3 }, hOut: { x: -1.6, y: 4.5 }, smooth: true, straight: false },
      { x: 517.4, y: 575.3, hIn: { x: 2.9, y: -2.3 }, hOut: { x: -5.2, y: -3.4 }, smooth: false, straight: false },
      { x: 498.0, y: 563.2, hIn: { x: 6.3, y: 0.4 }, hOut: { x: -4.0, y: 5.6 }, smooth: false, straight: false },
      { x: 482.8, y: 576.7, hIn: { x: 5.0, y: -4.7 }, hOut: { x: -1.3, y: 7.5 }, smooth: false, straight: false },
      { x: 473.5, y: 604.4, hIn: { x: 5.9, y: -5.5 }, hOut: { x: -5.9, y: -3.9 }, smooth: false, straight: false },
      { x: 457.5, y: 585.0, hIn: { x: 7.3, y: 3.4 }, hOut: { x: -5.6, y: 7.2 }, smooth: false, straight: false },
      { x: 438.3, y: 604.8, hIn: { x: 7.2, y: -5.7 }, hOut: { x: -2.3, y: 1.8 }, smooth: true, straight: false },
      { x: 429.4, y: 608.8, hIn: { x: 2.4, y: 2.3 }, hOut: { x: -0.0, y: 0.0 }, smooth: false, straight: false },
      { x: 435.4, y: 600.8, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 5.7, y: -8.4 }, smooth: false, straight: false },
      { x: 456.7, y: 567.2, hIn: { x: -7.8, y: 5.3 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: false },
      { x: 466.5, y: 575.3, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 6.7, y: -2.9 }, smooth: false, straight: false },
      { x: 482.7, y: 560.4, hIn: { x: -3.7, y: 5.7 }, hOut: { x: 1.8, y: -2.8 }, smooth: true, straight: false },
      { x: 488.3, y: 552.0, hIn: { x: -2.8, y: 2.1 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: false },
      { x: 506.7, y: 555.5, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: true },
      { x: 505.1, y: 540.3, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: true },
      { x: 506.7, y: 539.0, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: true },
      { x: 516.3, y: 542.9, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 0.8, y: -3.4 }, smooth: false, straight: false },
      { x: 516.0, y: 527.6, hIn: { x: -0.5, y: 1.1 }, hOut: { x: 0.0, y: -0.0 }, smooth: false, straight: false },
      { x: 517.6, y: 526.2, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 0.0, y: 0.0 }, smooth: false, straight: true },
      { x: 521.9, y: 528.7, hIn: { x: 0.0, y: 0.0 }, hOut: { x: 2.4, y: -5.1 }, smooth: false, straight: false }
    ]
  }
];

export function createDefaultMarks() {
  return DEFAULT_MARKS.map(cloneMark);
}
