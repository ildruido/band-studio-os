import sharp from "/tmp/c2/node/node_modules/sharp/lib/index.js";
for (const f of ["signed.png","signed.jpg","xmp.png","xmp.jpg"]) {
  const e=f.split(".")[1], n=f.split(".")[0];
  await sharp(f).toFile(`o_sharp_${n}.${e}`);                         // default re-encode
  await sharp(f).keepMetadata().toFile(`o_sharpkeep_${n}.${e}`);      // keep EXIF/XMP/ICC
  await sharp(f).resize(540).toFile(`o_sharpresize_${n}.${e}`);
  await sharp(f).toFormat("webp").toFile(`o_${n}_${e}.webp`);
}
