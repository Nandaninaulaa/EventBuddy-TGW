# EventBuddy — Frontend Client

The frontend client for **EventBuddy**, a full-stack smart event and hackathon management platform. Built with React 19, Vite, and Tailwind CSS.

---

## 1. Tech Stack

- **Core Framework**: [React 19](https://react.dev/)
- **Build Tool**: [Vite 8](https://vitejs.dev/)
- **Styling**: [Tailwind CSS 3](https://tailwindcss.com/) with PostCSS & Autoprefixer
- **Routing**: [React Router v7](https://reactrouter.com/)
- **Animation & Motion**: [Framer Motion 12](https://www.framer.com/motion/), [GSAP 3](https://gsap.com/), and [Lenis Smooth Scroll](https://lenis.darkroom.engineering/)
- **Data Visualization**: [Recharts 3](https://recharts.org/)
- **Icons**: [Lucide React](https://lucide.dev/)
- **HTTP Client**: [Axios](https://axios-http.com/) with request/response interceptors
- **Real-Time WebSockets**: [Socket.IO Client](https://socket.io/)
- **Notifications**: [React Hot Toast](https://react-hot-toast.com/)

---

## 2. Directory Structure

```
frontend/
├── public/                 # Static public assets, icons, hero videos
├── src/
│   ├── assets/             # Bundled SVG and media assets
│   ├── components/         # Reusable React components
│   │   ├── auth/           # RoleGuard, SocialAuthButtons
│   │   ├── community/      # CommunityChat component
│   │   ├── features/       # AiEventIdeaGenerator, EvaluationRubricEditor, etc.
│   │   ├── layout/         # Navbar, Layout wrappers
│   │   ├── live/           # DualLiveTimer, LiveAnnouncementBanner, TeamDrawer
│   │   └── ui/             # StatusBadge, EventCard, Modal, LoadingSpinner
│   ├── context/            # Global React Context (AuthContext)
│   ├── hooks/              # Custom React hooks (useAuth)
│   ├── pages/              # Routed view pages
│   │   ├── auth/           # Login, Register, VerifyOTP, Onboarding, Password Reset
│   │   ├── AdminDashboard.jsx
│   │   ├── AiOrganizerDashboard.jsx
│   │   ├── EmailScheduler.jsx
│   │   ├── EventCreate.jsx / EventEdit.jsx / EventDetail.jsx
│   │   ├── EventsDiscovery.jsx
│   │   ├── EventSubmit.jsx
│   │   ├── FormGenerator.jsx
│   │   ├── LandingPage.jsx
│   │   ├── OrganizerDashboard.jsx
│   │   ├── ParticipantDashboard.jsx
│   │   ├── Profile.jsx / PublicProfile.jsx
│   │   └── TeamMatching.jsx
│   ├── services/           # API and WebSocket client modules
│   │   ├── api.js          # Central Axios instance with JWT interceptor
│   │   ├── eventService.js # Event API methods
│   │   ├── formService.js  # Custom form API methods
│   │   ├── socket.js       # Authenticated Socket.IO client factory
│   │   └── submissionService.js # Submission & AI screening API methods
│   ├── App.jsx             # Top-level routing and layout composition
│   ├── index.css           # Global stylesheet and Tailwind directives
│   └── main.jsx            # Application entry point
├── tests/                  # Frontend unit tests
├── index.html              # Single-page application HTML entry
├── package.json            # Frontend dependency manifest
├── tailwind.config.js      # Tailwind design system configuration
└── vite.config.js          # Vite build and proxy configuration
```

---

## 3. Environment Configuration

Copy the example environment template:

```bash
cp .env.example .env
```

| Variable | Description | Default |
|---|---|---|
| `VITE_BACKEND_URL` | Base URL for Socket.IO connection and direct API access | `http://localhost:5000` |

> **Security Note:** In Vite, any variable prefixed with `VITE_` is baked into the public client-side bundle. Never store private API keys, secrets, or database credentials here.

---

## 4. API Proxy Configuration

In development, Vite proxies all `/api` requests directly to the backend to prevent cross-origin issues:

```javascript
// vite.config.js
server: {
  proxy: {
    '/api': {
      target: 'http://localhost:5000',
      changeOrigin: true,
      secure: false,
    }
  }
}
```

---

## 5. Available Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Starts the Vite development server at `http://localhost:5173` with Hot Module Replacement (HMR). |
| `npm run build` | Compiles and bundles production-ready static assets into `dist/`. |
| `npm run preview` | Locally serves the production build from `dist/` for verification. |
| `npm test` | Executes the unit test suite using Node.js's native test runner (`node --test`). |

---

## 6. Testing

Run frontend automated tests:

```bash
npm test
```
