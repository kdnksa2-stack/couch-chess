# Playora for Windows

A small desktop wrapper. It opens the live site, and opens a copy of `public/` built into the app when there is no internet.

To build the Windows app (from any computer with Node.js):

```
npm i -D electron@33.2.1 @electron/packager@18.3.6
cp -r ../public site && rm site/_headers
cp ../public/icon-512.png icon.png
npx electron-packager . Playora --platform=win32 --arch=x64 --out=out --ignore=out --ignore=node_modules
```

Then zip `out/Playora-win32-x64` and share it. People unzip it and run `Playora.exe`.
