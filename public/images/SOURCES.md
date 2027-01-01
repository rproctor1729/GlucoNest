# Image sources

Photographic sources and their licenses are listed below.

- `food.jpg`: https://images.unsplash.com/photo-1547592180-85f173990554 (used in the food workspace)
- `indian-meal.webp`: generated with the built-in image generation tool for the home page; generation details below. The 3 MB PNG master was removed from the deployed site and is kept in git history.

Photographs illustrate everyday life and food. The people shown are not represented as GlucoNest users or endorsers. The carousel’s 100 mg/dL reading is a separate, explicitly labelled editorial illustration; photographed device screens are not altered.

## Indian meal image generation

Mode: built-in image generation, new image, opaque background.

Final prompt:

Use case: photorealistic-natural. Asset type: editorial food photograph for GlucoNest website. Primary request: a beautiful authentic South Indian meal featuring soft white idli, a golden crisp dosa, a green mung-bean pesarattu, a small bowl of plain white rice, and a separate small bowl of thick white curd. Arrange all five clearly recognisable foods together on a banana leaf and simple ceramic serving dishes on a warm natural table. A couple of small bowls of coconut chutney and sambar may accompany them. Style: premium natural food photography, appetising and culturally authentic, soft daylight, earthy warm neutral colours. Composition: square image, overhead to slightly angled view, all five dishes comfortably within the central frame so the image works in a tall website crop. No people, no hands, no text, no logos, no watermarks.

## Guide library images

Four topic photographs under `guides/` were created with built-in image generation. See [the complete prompts and output filenames](guides/GENERATION.md). The glucose-metrics card is a code-native SVG illustration, not patient data.


## Home carousel: real photography

No generated photographs are used in this carousel. Files are bundled locally, served as responsive 720px and 1080px WebP variants of the original photographs, and have not been retouched to alter bodies, hands, medical devices, or device readings. Responsive crops are applied in CSS.

- `hero/insulin-{720,1080}.webp`: Sweet Life, [person administering insulin](https://unsplash.com/photos/a-person-injecting-insulin-into-stomach-for-diabetes-management-Q2WEVTw6wyw), [Unsplash license](https://unsplash.com/license). Asset: https://images.unsplash.com/photo-1683717469213-a8ba4854ec8f?auto=format&fit=crop&w=1400&q=85
- `hero/checking-{720,1080}.webp`: Polina Tankilevitch, [woman holding a glucometer](https://www.pexels.com/photo/woman-in-white-shirt-holding-a-glucometer-5469147/), [Pexels license](https://www.pexels.com/license/). Asset: https://images.pexels.com/photos/5469147/pexels-photo-5469147.jpeg?auto=compress&cs=tinysrgb&w=1400
- `hero/meter-{720,1080}.webp`: Mikhail Nilov, [hands holding a glucometer](https://www.pexels.com/photo/overhead-shot-of-a-person-s-hands-holding-a-glucometer-8669940/), [Pexels license](https://www.pexels.com/license/). Asset: https://images.pexels.com/photos/8669940/pexels-photo-8669940.jpeg?auto=compress&cs=tinysrgb&w=1400

The original JPEG files remain in Git history. The photos have not been modified other than resizing, WebP encoding and browser cropping. No stock subject is presented as providing a testimonial.

## Knowledge Hub illustration

`knowledge-hub.webp` was generated using the built-in image generation tool and optimized for the Hub header.

Landscape 3:2 editorial gouache and colored-pencil illustration for an Indian type 1 diabetes learning library. An Indian young adult in a short-sleeved teal shirt with a small round white CGM on the upper arm, seated reading a tablet showing a single simple glucose trend line, with a notebook and a small steel plate with idli nearby. Warm off-white paper, muted petrol teal, ochre, terracotta, soft daylight, hand-painted textures, thoughtful and serene, beautifully simplified shapes. Frame subjects in the middle so the composition crops well. No lettering, numbers, logos or badges.
