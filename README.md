# This cat is one flat photo

[![Live demo](https://img.shields.io/badge/Live%20demo-2EA44F)](https://safasalam.github.io/cat-3d/)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)

One flat photo of a cat, turned into a 3D cat that watches your finger. The 3D engine is written from scratch in plain JavaScript, with no 3D library and no graphics card code.

**[Try it](https://safasalam.github.io/cat-3d/)**

![The cat as a flat photo, as triangles, as a bare grey shape, and finished](images/preview.jpg)

This is day 3 of learning computer graphics from scratch, by philsafa. Day 1 was [a portrait made of straight lines](https://github.com/SafaSalam/tiny-graphics-engine) and day 2 was [a black hole](https://github.com/SafaSalam/black-hole).

## What you can do

- **Move your finger or mouse** and he looks at it. Eyes first, then his head.
- **Take him apart** with the four buttons, to see each stage of making him.
- **Change the number of triangles** and watch him go from blocky to smooth.

## How it works

Almost everything you see in a 3D game is a skin of flat triangles with a picture wrapped around it. So is he.

1. **Cut the photo into triangles.** About 31,000 of them for the finished cat.
2. **Push them into shape.** The nose comes out, the eyes go in, the cheeks curve away.
3. **Turn every corner of every triangle.** That's the sines and cosines from school.
4. **Flatten it onto the screen.** Divide by the distance, so closer things look bigger. That one division is what makes it look 3D.
5. **Fill in the triangles.** If two of them cover the same pixel, keep the nearer one.
6. **Colour each pixel** from the matching spot on the photo, then light it.

## Where to start reading

- [engine.js](src/engine.js) does steps 3 to 6.
- [sculpt.js](src/sculpt.js) is the shape of his face.
- [cheek.js](src/cheek.js) builds the side of his face the camera never saw.
- [mesh.js](src/mesh.js) joins the shape and the photo together.

## What's faked

- **His shape is made by hand.** The code doesn't work it out from the photo, so it only fits this photo. That's why you can't upload your own.
- **His far cheek is a guess.** The photo never showed it, so it's covered with fur copied from his other cheek.
- **He can't turn all the way round.** There is no back to his head.

Everything here is a standard method in 3D graphics. This is my version, built to understand it.

## Run it

There is nothing to install. You need Python for the local server and Node 22 or newer for the tests.

```bash
npm start
```

Then open http://localhost:8000. The picture gets less sharp by itself if your device can't keep up.

```bash
npm test
```

The original cat photo is Chelsea, by Stefan van der Walt, released under CC0.

## The series

Learning computer graphics from scratch, by philsafa.

| Day | Project |
| --- | --- |
| 1 | [Tiny graphics engine](https://github.com/SafaSalam/tiny-graphics-engine): a photo rebuilt from straight lines |
| 2 | [A cat behind a black hole](https://github.com/SafaSalam/black-hole): light bent live in the browser |
| 3 | [This cat is one flat photo](https://github.com/SafaSalam/cat-3d): a 3D engine in plain JavaScript |
| 3 | [Eau de chat](https://github.com/SafaSalam/eau-de-chat): why glass looks like glass |
| 4 | [Tree from code](https://github.com/SafaSalam/tree-from-code): a tree grown to match a photo |
