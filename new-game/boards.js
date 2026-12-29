"use strict";

// The levels, in the order they are played. Each board is drawn as 10 rows of 10 tiles:
//   #  rock      .  open ground
//   Y  you       O  an ogre       A  an archer

const BOARDS = [
  {
    name: "Open Ogre",
    map: `
      . . . . . . . . . .
      . . . . . . . O . .
      . . . . . . . . . .
      . . . . . . . . . .
      . . . . . . . . . .
      . . . . . # . . . .
      . . . . # # # . . .
      . . . . . . # # . .
      . . . . . . . . . .
      . Y . . . . . . . .
    `,
  },
  {
    name: "Duck and Cover",
    map: `
      . . . . . . . . . .
      . . A . . . . . . .
      . . . . . . . . A .
      . . . . . # # . . .
      . . . . . . # # # .
      . . . . . . . . . .
      . . . . . . . . . .
      . . # # # . . . . .
      . . . . . . . . . .
      . Y . . . . . . . .
    `,
  },
  {
    name: "Rocky Meadow",
    map: `
      . . . . . . . . . A
      . . . . . . . O . .
      . . . # . . . . . .
      . . . . # . . . . .
      . . . # . . . . . .
      . . . . . . . . # .
      . . . . # . # # . .
      . . . . . # . . . .
      . . . . . . . . . .
      . Y . . . . . . . .
    `,
  },
];
