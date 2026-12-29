# Camera geometry explorer

An interactive computer vision lesson. Type, slide or drag a camera's position, rotation and lens settings, and watch the 3D scene, the camera's image and the matrix math update together.

**Open it:** https://bobble1118.github.io/camera-explorer/

It covers one camera, lens distortion and two-camera geometry, using OpenCV conventions.

## Run it locally

There is no build step, but browsers block JavaScript modules opened straight from disk, so use a small local server:

```
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Deployment

GitHub Pages serves the root of the `main` branch. Every push to `main` updates the site.

## Credits

3D rendering uses [three.js](https://threejs.org), included in `vendor/` under the [MIT license](vendor/three-LICENSE.txt).
