# Cinevibe 🎬

A voice-based social club for cinephiles to discuss films in real-time. Built with Next.js 16, React 19, and Tailwind CSS.

![Cinevibe](https://images.unsplash.com/photo-1536440136628-849c177e76a1?w=1200)

## ✨ Features

### 🔐 Authentication
- OAuth login with Google, X (Twitter), and Apple
- Seamless entry to the cinema lobby

### 🏠 Dashboard
- Browse 15+ live discussion rooms
- Real-time search by film or tag
- Visual waveforms for active rooms
- Room cards with participant counts and tags

### 🎙️ Room Experience
- **Room Master Controls**:
  - Give/Take microphone from participants
  - Take all mics (emergency mute)
  - Lock/Unlock room
  - Controlled vs Open mic modes
  - Transfer room ownership
  - Close room

- **Participant Features**:
  - Raise hand to request speaking
  - Mute/Unmute self
  - Real-time speaking indicators
  - View participant status

### 🎨 Design
- **Cinematic aesthetic** with Cormorant Garamond font
- **Dark theme** optimized for movie discussions
- **Responsive grid** adapts from mobile to ultrawide
- **Smooth animations** using CSS transforms (GPU-accelerated)
- **Red LIVE indicators** for active rooms
- **Teal/Violet gradient accents**

## 🛠️ Tech Stack

| Technology | Version |
|------------|---------|
| Next.js | 16.1.6 |
| React | 19.2.3 |
| TypeScript | 5.x |
| Tailwind CSS | 4.x |
| Motion | Latest |
| shadcn/ui | Components |

## 🚀 Getting Started

### Prerequisites
- Node.js 18+
- npm or yarn

### Installation

```bash
# Clone the repository
git clone <your-repo-url>
cd cine-vibe

# Install dependencies
npm install

# Run development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Build for Production

```bash
npm run build
npm run start
```

## 📁 Project Structure

```
app/
├── components/
│   ├── ui/              # shadcn/ui components
│   ├── AudioWaveform.tsx    # Animated waveform bars
│   ├── CreateRoomModal.tsx  # Room creation form
│   ├── DashboardScreen.tsx  # Main dashboard
│   ├── LandingScreen.tsx    # Landing page
│   ├── LoginScreen.tsx      # OAuth login
│   ├── ParticipantCard.tsx  # Participant display
│   ├── RoomCard.tsx         # Room card component
│   └── RoomScreen.tsx       # Room interface
├── dashboard/
│   └── page.tsx         # Dashboard route
├── login/
│   └── page.tsx         # Login route
├── room/
│   └── page.tsx         # Room route
├── globals.css          # Global styles & animations
├── layout.tsx           # Root layout with font
└── page.tsx             # Landing route
```

## 🎯 Key Features Explained

### Voice Control System
Room masters control the conversation flow:
1. **Give Mic** - Allow a participant to speak (shows confirmation)
2. **Take Mic** - Remove speaking privilege (immediate)
3. **Take All Mics** - Emergency mute all participants

### Waveform Animation
- GPU-accelerated CSS animations
- 8 bars per room card with staggered delays
- Static bars for inactive rooms
- Smooth performance across 15+ cards

### Responsive Grid
- Mobile: 1 column
- Tablet: 2 columns  
- Laptop: 3-4 columns
- Desktop: 4-5 columns
- Ultrawide: 5 columns

## 🎨 Design System

### Colors
- **Background**: zinc-950 (near black)
- **Surface**: zinc-900/50 (translucent)
- **Primary**: Teal-500 to Violet-500 gradient
- **LIVE**: Red-500
- **Text**: White / zinc-400 / zinc-500

### Typography
- **Font**: Cormorant Garamond (serif)
- **Weight**: 600 (semi-bold)
- **Style**: Classic cinema aesthetic

### Spacing
- Full-screen layout
- Reduced side margins on large screens
- Consistent 4px/8px/16px spacing scale

## 🔧 Customization

### Adding More Rooms
Edit `rooms` array in `app/components/DashboardScreen.tsx`:

```typescript
const rooms = [
  {
    id: 16, // unique ID
    title: "Your Room Title",
    image: "https://your-image-url.jpg",
    tags: ["#Tag1", "#Tag2", "#Tag3"],
    participants: 0, // initial count
    isLive: true,
  },
  // ... more rooms
];
```

### Changing Fonts
Update `app/layout.tsx`:

```typescript
import { Your_Font } from "next/font/google";

const yourFont = Your_Font({
  variable: "--font-your-font",
  subsets: ["latin"],
});
```

### Theme Customization
Edit CSS variables in `app/globals.css`:

```css
:root {
  --color-primary: #your-color;
  --color-secondary: #your-color;
}
```

## 📱 Responsive Breakpoints

| Breakpoint | Width | Cards per row |
|------------|-------|---------------|
| Mobile | < 640px | 1 |
| sm | 640px+ | 2 |
| lg | 1024px+ | 3 |
| xl | 1280px+ | 4 |
| 2xl | 1536px+ | 5 |

## 🤝 Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License.

## 🙏 Acknowledgments

- [Next.js](https://nextjs.org/) for the amazing framework
- [Tailwind CSS](https://tailwindcss.com/) for utility-first styling
- [shadcn/ui](https://ui.shadcn.com/) for beautiful components
- [Motion](https://motion.dev/) for animations
- [Lucide Icons](https://lucide.dev/) for iconography

---

Made with ❤️ for cinephiles everywhere.
