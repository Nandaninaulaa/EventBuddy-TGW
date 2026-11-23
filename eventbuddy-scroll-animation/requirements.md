════════════════════════════════════════════════════════════════════════════════
PROJECT: EventBuddy Premium Scroll-Based Hero Animation Implementation
DELIVERABLE: Cinematic scroll-triggered video animation with professional transitions
PRIORITY: Critical path — homepage hero redesign
════════════════════════════════════════════════════════════════════════════════

CONTEXT & BACKGROUND
════════════════════════════════════════════════════════════════════════════════

EventBuddy is a premium AI-powered hackathon management SaaS platform. The new 
hero section animation represents the visual entry point for all visitors. The 
animation is cinematic, dark-themed (navy/purple/pink), and should feel like a 
premium product launch (similar to Linear.app, Vercel, Framer homepage quality).

We have 4 pre-generated Google Flow video clips ready for integration. Your task 
is to implement these into a scroll-triggered hero animation with professional 
transitions and card/page effects that matches industry-standard SaaS landing pages.

════════════════════════════════════════════════════════════════════════════════
VIDEO MATERIALS PROVIDED
════════════════════════════════════════════════════════════════════════════════

You will receive 4 MP4 video files:

1. clip_1_approach.mp4 (~8s)
   - Content: Aerial drone descending toward tech campus at night
   - Animation: Smooth camera descent → acceleration toward building facade
   - Ends on: Window lock (camera 2m from illuminated window)
   - Quality: 1920×1080, 24fps, cinematic motion blur

2. clip_2_entry_reveal.mp4 (~8s)
   - Content: Camera passes through glass window → interior tech workspace reveal
   - Animation: Rippling glass refraction transition → interior camera deceleration
   - Ends on: Wide shot of standing desk with closed MacBook Pro
   - Quality: 1920×1080, 24fps, ray-traced lighting

3. clip_3_laptop_opens.mp4 (~8s)
   - Content: Camera glides toward MacBook → lid opens → screen-glow blooms
   - Animation: Smooth forward motion → loading screen appearance
   - Ends on: Close-up of brightening laptop display (loading interface visible)
   - Quality: 1920×1080, 24fps, warm screen-glow lighting

4. clip_4_platform_reveal.mp4 (~8s)
   - Content: Dashboard loads inside screen → UI animates in → logo/tagline fade in
   - Animation: Staggered element entrance → logo zoom → static hold
   - Ends on: EventBuddy logo + tagline "Where Ideas Compete. Where Talent Wins." 
             centered on deep navy background with purple glow (STATIC HOLD)
   - Quality: 1920×1080, 24fps, glowing UI elements

════════════════════════════════════════════════════════════════════════════════
CRITICAL VIDEO PREP TASK (TRIMMING & CLIPPING)
════════════════════════════════════════════════════════════════════════════════

BEFORE stitch the clips, you must trim out extra/unused footage and ensure 
professional seamless transitions. Follow this exact procedure:

CLIP 1 TRIMMING:
  - Start frame: First visible frame of aerial campus shot (remove any fade-in)
  - End frame: The frame where camera LOCKS onto the illuminated window 
    (remove any overshooting, pan, or secondary movement)
  - Trim excess: Remove any black frames, flicker, or artifact frames at start/end
  - Duration after trim: Exactly 7.8–8.0 seconds
  - Transition point: Clean lock onto window — ready for seamless pass-through

CLIP 2 TRIMMING:
  - Start frame: FIRST frame of glass refraction ripple effect 
    (this is the connection FROM Clip 1)
  - End frame: The frame where interior fully reveals with desk, MacBook, and 
    surrounding workspace visible (remove any late pans or camera adjustments)
  - Trim excess: Remove black frames, loading artifacts, or over-rotations
  - Duration after trim: Exactly 7.8–8.0 seconds
  - Transition point: Glass refraction should match/sync with Clip 1's lock-on

CLIP 3 TRIMMING:
  - Start frame: Camera's first movement toward the MacBook on desk 
    (remove any delayed start)
  - End frame: The frame where laptop screen reaches maximum brightness and 
    loading interface is fully visible (remove fade-outs or screen-off frames)
  - Trim excess: Remove black frames, seek artifacts, jerky movements
  - Duration after trim: Exactly 7.8–8.0 seconds
  - Transition point: Clean connection from Clip 2's desk reveal to Clip 3's approach

CLIP 4 TRIMMING:
  - Start frame: First frame of dashboard elements beginning to fade in 
    (should sync with Clip 3's screen brightness)
  - End frame: EventBuddy logo and tagline in STATIC HOLD position 
    (the final 2 seconds should be completely static — NO fade to black, 
    NO color shift, NO movement)
  - Trim excess: Remove any late animations, flicker, or overshooting
  - Duration after trim: Exactly 7.8–8.0 seconds (last 2 seconds = static hold)
  - Final state: Logo centered, tagline visible, colors stable, glowing steadily

STITCHING PROCEDURE:
  1. Trim all 4 clips individually (preserve 24fps timeline)
  2. Open editing software (DaVinci Resolve, Premiere Pro, or CapCut)
  3. Import all 4 trimmed clips in order
  4. Place clips on timeline: Clip 1 → Clip 2 → Clip 3 → Clip 4
  5. Connections: HARD CUTS ONLY — no crossfades, no transitions between clips
     (each clip was designed to connect seamlessly via motion continuity)
  6. Check for pacing: Watch playback at normal speed — should feel like one 
     continuous 32-second shot with no stutters, jumps, or disconnects
  7. Audio: Ensure all clips are MUTED (no audio track in final export)
  8. Final export: H.264 MP4, 1920×1080, 24fps, 8–12 Mbps bitrate, 
     keyframe every 6 frames (CRITICAL for smooth scroll-scrubbing)
  9. File output: eventbuddy_scroll_hero_stitched.mp4 (~32 seconds, ~48–64 MB)

════════════════════════════════════════════════════════════════════════════════
SCROLL-TRIGGERED ANIMATION IMPLEMENTATION
════════════════════════════════════════════════════════════════════════════════

Once video is stitched and trimmed, implement into EventBuddy homepage with these 
specifications:

HERO SECTION STRUCTURE:
  • Total scroll height: 400vh (4x viewport height for smooth 32-second playback)
  • Video container: sticky, top: 0, height: 100vh, z-index: 1
  • Overlay content layer: positioned absolutely over video, z-index: 2
  • Trigger: starts at top of hero section, ends at bottom
  • Scroll behavior: linear (scroll speed = playback speed)

VIDEO PLAYBACK CONTROL:
  • Library: GSAP ScrollTrigger (https://greensock.com/scrolltrigger/)
  • Method: Scrubbing (video.currentTime = progress * duration)
  • Keyframe interval: Every 6 frames (0.25s at 24fps) for instant seeking
  • Preload strategy: Load metadata on page load, full buffer when section visible
  • Fallback: Static poster image + autoplay loop on low-end/mobile devices

SCROLL BEHAVIOR SPECS:
  • Scroll is PINNED during video playback (background content doesn't move behind video)
  • Scroll speed: Adjustable — currently 1 scroll section = entire video duration
  • Smoothing: requestAnimationFrame for frame-by-frame accuracy
  • No looping: Video plays once through scroll, then freezes on final frame

════════════════════════════════════════════════════════════════════════════════
PROFESSIONAL TRANSITION & CARD EFFECTS (POST-VIDEO)
════════════════════════════════════════════════════════════════════════════════

After the video completes, the hero section should transition into the next 
section with premium SaaS website polish:

PHASE 1: VIDEO COMPLETION (after scroll reaches 99% progress)
  • Duration: 0.5s
  • Action: Logo + tagline reach STATIC HOLD in Clip 4's final frame
  • Effect: Subtle glow pulse on logo (opacity: 1 → 1.05 → 1) over 1 second
  • Trigger: Hero overlay content fades in (opacity: 0 → 1)

PHASE 2: HERO CONTENT REVEAL (after video freezes)
  • Overlay elements: 
    - H1 "EventBuddy" (fade in + scale: 0.95 → 1.0 over 0.6s)
    - Tagline "Where Ideas Compete. Where Talent Wins." (fade in over 0.8s)
    - CTA buttons: "Explore Events", "Learn More" (fade in + translateY: 20px → 0 over 1s)
  • Background: Deep navy (#0F172A) with purple radial gradient
  • Text color: White with text-shadow for depth
  • Interaction: Hover on buttons triggers scale + shadow effect (industry standard)

PHASE 3: PAGE TRANSITION TO NEXT SECTION
  • Next section: Features carousel / Event showcase cards
  • Transition type: Parallax scroll + card reveal
  • Card animation:
    - Cards enter from bottom on scroll
    - Each card has: fade-in + translateY(-30px → 0) + scale(0.9 → 1)
    - Stagger: 0.15s delay between each card
    - On hover: scale(1.02) + box-shadow elevation + color accent highlight
  • Section divider: Subtle gradient line or shape morph (no harsh line)

PHASE 4: NAVIGATION & PAGE FLOW
  • Sticky navigation: Updates active link as user scrolls past each section
  • Smooth scroll: All internal links use smooth scroll behavior
  • Parallax background elements: Subtle movement (10–20% slower than scroll)
    to create depth between video and next content sections

════════════════════════════════════════════════════════════════════════════════
VISUAL & COLOR SPECIFICATIONS
════════════════════════════════════════════════════════════════════════════════

Color Palette (must be consistent across all animations):
  • Primary Background: Deep Navy (#0F172A)
  • Secondary Background: Slate (#1E293B)
  • Accent Primary: Purple (#7C3AED)
  • Accent Secondary: Pink (#EC4899)
  • Accent Tertiary: Cyan (#06B6D4)
  • Text Primary: White (#FFFFFF)
  • Text Secondary: Light Gray (#E2E8F0)
  • Glow effects: Purple glow on text/UI (box-shadow: 0 0 20px rgba(124, 58, 237, 0.3))

Typography:
  • Headlines: Sans-serif, font-weight: 700, font-size: 3–5rem
  • Body: Sans-serif, font-weight: 400, font-size: 1–1.25rem
  • All text on dark backgrounds must have contrast ratio ≥ 4.5:1 (WCAG AA)

Animations:
  • Easing: ease-in-out-cubic (smooth acceleration/deceleration)
  • Transitions: 0.3–1.0s duration depending on element importance
  • No animations > 2s (feels sluggish)
  • All animations must be GPU-accelerated (use transform/opacity, not position)

════════════════════════════════════════════════════════════════════════════════
TECHNICAL IMPLEMENTATION REQUIREMENTS
════════════════════════════════════════════════════════════════════════════════

Framework: React (existing codebase)
  • Create new component: /frontend/src/components/HeroScrollAnimation.jsx
  • Accepts props: videoSrc, posterSrc, overlayContent (title, tagline, buttons)
  • Exports reusable component for future use

Dependencies:
  • gsap: ^3.12.0 (for animations)
  • gsap/ScrollTrigger: built-in with gsap
  • No additional heavy libraries (keep bundle lean)

HTML Structure:
  <section class="hero-scroll-wrapper">
    <div class="hero-scroll-container">
      <video 
        src="/videos/eventbuddy_scroll_hero_stitched.mp4"
        poster="/images/eventbuddy_hero_poster.jpg"
        preload="metadata"
        muted
        playsinline
      />
      <div class="hero-overlay">
        <h1>EventBuddy</h1>
        <p class="tagline">Where Ideas Compete. Where Talent Wins.</p>
        <div class="cta-buttons">
          <button class="btn btn-primary">Explore Events</button>
          <button class="btn btn-secondary">Learn More</button>
        </div>
      </div>
    </div>
  </section>

CSS Requirements:
  • hero-scroll-wrapper: height 400vh, position relative
  • hero-scroll-container: position sticky, top 0, height 100vh, overflow hidden
  • video: position absolute, top 0, left 0, width 100%, height 100%, object-fit cover
  • hero-overlay: position absolute, top 50%, left 50%, transform translate(-50%, -50%), 
    text-align center, z-index 2
  • All transitions use GPU acceleration (transform, opacity only)

JavaScript Requirements:
  • GSAP ScrollTrigger initialization on component mount
  • Scrubbing logic: progress (0→1) mapped to video.currentTime (0→duration)
  • requestAnimationFrame for smooth frame updates
  • Event listeners:
    - onLoadedMetadata: freeze video at 0:00
    - onScroll: update currentTime based on scroll position
    - onScrollEnd: trigger overlay fade-in when progress ≥ 0.99
  • Cleanup: Kill ScrollTrigger on component unmount

Performance Optimization:
  • Lazy load video: preload="metadata" initially, full buffer on viewport entry
  • Intersection Observer for section visibility detection
  • Throttle scroll events (requestAnimationFrame already handles this)
  • Preload poster image before video (fallback for slow connections)
  • Service Worker caching of video file (optional but recommended)

Mobile Responsiveness:
  • Breakpoint: 768px
  • On mobile: Disable scroll-scrub, show static poster + autoplay loop instead
  • Overlay text: Responsive font sizes (vw units)
  • Buttons: Tap-friendly (min 48px height/width)
  • Video: Works with prefers-reduced-motion media query

Browser Compatibility:
  • Chrome/Edge: ✅ Full support
  • Firefox: ✅ Full support
  • Safari (desktop): ✅ Full support (use playsinline attribute)
  • Safari (iOS): ✅ Full support with muted attribute + autoplay
  • IE11: ❌ Graceful degradation (fallback to poster image)

════════════════════════════════════════════════════════════════════════════════
DELIVERABLES CHECKLIST
════════════════════════════════════════════════════════════════════════════════

Upon completion, deliver:

✅ 1. Stitched & trimmed video file
   - Filename: eventbuddy_scroll_hero_stitched.mp4
   - Duration: ~32 seconds
   - Format: H.264 MP4, 1920×1080, 24fps, 8–12Mbps, keyframe interval 6 frames
   - Location: /public/videos/

✅ 2. HeroScrollAnimation.jsx component
   - Location: /frontend/src/components/HeroScrollAnimation.jsx
   - Props: videoSrc, posterSrc, overlayContent
   - Fully functional with GSAP ScrollTrigger

✅ 3. CSS stylesheet (HeroScrollAnimation.module.css or inline)
   - All styles for scroll container, video, overlay, buttons
   - Mobile responsive breakpoints included
   - GPU-accelerated animations

✅ 4. Integration into App.jsx
   - HeroScrollAnimation mounted at correct position
   - Props passed correctly
   - No conflicts with existing styles/components

✅ 5. Poster image for video fallback
   - Filename: eventbuddy_hero_poster.jpg
   - Dimensions: 1920×1080
   - Content: Final frame from Clip 4 (logo + tagline)
   - Format: JPEG, optimized for web (<200KB)

✅ 6. Documentation
   - README with implementation notes
   - Browser compatibility chart
   - Performance metrics (LCP, CLS, FID)
   - Future enhancement suggestions

✅ 7. Testing report
   - Chrome, Firefox, Safari, mobile Safari
   - Scroll speed smooth at all resolutions
   - No seek lag during scrubbing
   - Overlay transitions cleanly
   - CTA buttons functional + hover states work
   - Mobile fallback tested and functional

════════════════════════════════════════════════════════════════════════════════
ACCEPTANCE CRITERIA (MUST PASS)
════════════════════════════════════════════════════════════════════════════════

✅ Video plays smoothly when user scrolls through hero section
✅ No stuttering, lag, or frame drops during scroll-scrubbing
✅ Clips connect seamlessly (no visible jumps between Clip 1→2→3→4)
✅ Overlay content fades in smoothly after video ends
✅ All CTA buttons are clickable and have hover effects
✅ Mobile fallback works: static image + autoplay loop
✅ Keyboard navigation works (Tab to buttons, Enter to activate)
✅ Video preloads efficiently (LCP < 3s on 4G)
✅ No console errors or warnings
✅ Looks professional comparable to Linear.app / Vercel / Framer homepage quality

════════════════════════════════════════════════════════════════════════════════
REFERENCE EXAMPLES (For Quality Standards)
════════════════════════════════════════════════════════════════════════════════

Study these for animation polish & premium feel:
- Linear.app (https://linear.app) — scroll-triggered animations, smooth transitions
- Vercel.com (https://vercel.com) — card reveals, parallax effects
- Framer.com (https://framer.com) — cinematic hero, motion design
- Stripe.com (https://stripe.com) — premium card interactions
- Notion.so (https://notion.so) — smooth page transitions

════════════════════════════════════════════════════════════════════════════════
TIMELINE & PRIORITY
════════════════════════════════════════════════════════════════════════════════

PHASE 1 (Day 1): Trim & stitch video clips
PHASE 2 (Day 2): Implement HeroScrollAnimation component + GSAP ScrollTrigger
PHASE 3 (Day 3): Polish animations, add mobile fallback, optimize performance
PHASE 4 (Day 4): Cross-browser testing, refinements, documentation
PHASE 5 (Day 5): Final QA, deployment to staging, handoff to production

Priority: CRITICAL PATH — hero animation is first impression for all visitors

════════════════════════════════════════════════════════════════════════════════
QUESTIONS FOR ANTIGRAVITY BEFORE STARTING
════════════════════════════════════════════════════════════════════════════════

1. Do you have CapCut/DaVinci/Premiere Pro for video trimming, or should I do this 
   beforehand?
2. Will you handle poster image extraction from Clip 4, or should I provide it?
3. For card transitions post-video, should I provide existing feature cards/content, 
   or would you like me to design placeholder cards?
4. Any specific button styles for CTA (solid, gradient, outline)?
5. Should overlay text be customizable per page load (A/B testing), or static?

════════════════════════════════════════════════════════════════════════════════
