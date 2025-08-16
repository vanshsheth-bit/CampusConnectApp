Place your raw screenshots here named exactly:

- s1.(png|jpg|jpeg|webp|svg)
- s2.(png|jpg|jpeg|webp|svg)
- s3.(png|jpg|jpeg|webp|svg)

Recommended: PNG or JPG originals.

Then from the landing/ folder run:

  npm install   # first time or after dependency changes
  npm run screenshots

The script will generate 900x1800 optimized WebP files at:
- public/screenshots/s1.webp
- public/screenshots/s2.webp
- public/screenshots/s3.webp

You can re-run anytime after replacing the inputs.
