# abstraction-solutions.com

## Adding an AI Education video

Every new video needs all of these, or coins and certification picks won't work for it:

1. The video file in `videos/shorts/` (or `videos/`), and its card on `services/education.html` with a `data-video-id`.
2. **In the quote-engine repo, `education_videos.json`:** an entry under that same id with
   - `title`: as shown on the card
   - `seconds`: the real length (coins are worked out from it)
   - `fields`: the certification fields it builds toward, main one first
     (`ai`, `genai`, `data`, `cloud`, `business`, `governance`, `pm`); these steer each viewer's certification picks
   - `technical`: `true` for the maths-heavy ones
3. **In the quote-engine repo, `education_quiz.json`:** at least one quiz question for the video (`lesson_id` = its id),
   with 4 choices, `answer_index`, `field` and `explanation`.
4. Run the quote-engine tests (`python tools/run_tests.py`): `test_progress` fails if a video is missing any of these,
   and `test_quiz` fails if it has no question.
5. Push quote-engine first, then the site.


## Testimonials

The "What clients say" section on the home page (and the single quotes on Services and AI Education) stays hidden until `testimonials.json` has at
least one approved quote. Only add a client after they agree **in writing** (an email is fine) to be quoted by
name. Keep that email. Then add an entry and push:

```json
[
  {
    "quote": "Their exact words, unedited except for typos.",
    "name": "First Last",
    "role": "Owner",
    "organization": "Their Business",
    "photo": "images/their-headshot.webp",
    "permission_date": "2027-01-15"
  }
]
```

No `photo` yet? Leave it `""` and a dashed circle with their initials holds the place. An entry with `"waiting": true` shows a
marked empty slot ("[TODO] Testimonial to come"): give it a quote and a permission date, then delete the `waiting` line.

Entries without a `permission_date` (YYYY-MM-DD) are never shown. The first three are shown.
