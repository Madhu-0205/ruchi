# Stage P8 — Image Generation Register

## Format
All images are 1184×880 WebP, stored as `public/food/<recipe-id>.webp`, registered in `src/lib/data/image-manifest.ts`.

## Registered images (35)
1. soya-keema-bhurji
2. besan-egg-white-omelette-wrap
3. tofu-broccoli-teriyaki
4. rajma-quinoa-khichdi
5. tandoori-chicken-tikka-bowl
6. curd-paneer-protein-rice
7. lemon-coriander-egg-drop-soup
8. soya-oats-upma
9. peri-peri-chicken-sweet-potato
10. kala-chana-pulao
11. spinach-egg-white-shakshuka
12. paneer-capsicum-kadhai
13. zero-oil-chicken-keema-matar
14. moong-dal-paneer-khichdi
15. garlic-herb-fish-zucchini
16. tofu-sweet-corn-pepper-fry
17. mushroom-chicken-rice
18. besan-paneer-chilla-pizza
19. spicy-egg-soya-fried-rice
20. andhra-pepper-prawn-fry
21. masoor-dal-spinach-curry
22. chicken-hung-curd-shawarma-bowl
23. oats-egg-white-dosa
24. soya-broccoli-garlic-stir-fry
25. egg-bhurji-whole-wheat-toast
26. paneer-tikka-masala
27. chicken-cabbage-stir-fry
28. foxtail-millet-dal-pongal
29. tofu-bhurji-peas-tomatoes
30. chicken-lentil-dal-stew
31. peanut-butter-whey-overnight-oats
32. paneer-cocoa-mousse
33. roasted-chana-peanut-chaat
34. honey-chilli-chicken-capsicum
35. banana-whey-mug-cake

## Regeneration notes
- #9 `peri-peri-chicken-sweet-potato` regenerated twice; final image shows charred chicken pieces with roasted potato cubes.
- #11 `spinach-egg-white-shakshuka` regenerated five times; final image still shows a runny/sunny-side-up yolk and is marked HOLD.
- #13 `zero-oil-chicken-keema-matar` regenerated three times; final image shows small minced-chicken crumbles.
- #34 `honey-chilli-chicken-capsicum` regenerated once; final image shows bite-size chicken pieces and peppers.

## Provenance
Every new manifest record uses:
`AI-generated editorial photograph created for RUCHI. Not evidence that the recipe was physically cooked.`

## Mapping
URL keys and download commands are recorded in `/tmp/p8-map.tsv`. Raw downloads are in `/tmp/p8-raw/`. Converted WebP files are in `public/food/`.