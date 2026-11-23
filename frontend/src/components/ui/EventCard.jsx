import React from "react";
import { Link } from "react-router-dom";
import { Calendar, MapPin, Globe, ChevronRight } from "lucide-react";
import StatusBadge from "./StatusBadge";

const EventCard = ({ event, linkTo }) => {
  const {
    _id,
    title,
    description,
    category,
    eventType,
    location,
    virtualLink,
    bannerUrl,
    eventStart,
    status
  } = event;

  const getGradient = (cat) => {
    switch (cat?.toLowerCase()) {
      case "hackathon":
        return "from-violet-900/60 to-slate-900";
      case "seminar":
        return "from-blue-900/60 to-slate-900";
      case "workshop":
        return "from-amber-900/60 to-slate-900";
      default:
        return "from-emerald-900/60 to-slate-900";
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return "N/A";
    return new Date(dateStr).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric"
    });
  };

  return (
    <div className="glass-card border border-white/10 flex flex-col justify-between hover:border-white/20 transition-all duration-200 overflow-hidden group">
      {/* Banner image or fallback gradient */}
      <div className="relative">
        {bannerUrl ? (
          <img src={bannerUrl} alt={title} className="w-full h-36 object-cover" />
        ) : (
          <div className={`w-full h-36 bg-gradient-to-br ${getGradient(category)} flex items-center justify-center`}>
            <span className="text-2xl font-black text-white/10 uppercase tracking-widest">{category}</span>
          </div>
        )}
        <div className="absolute top-3 left-3 flex gap-2">
          <StatusBadge status={status} />
        </div>
      </div>

      <div className="p-5 flex-1 flex flex-col justify-between">
        <div>
          <span className="text-[9px] font-bold uppercase tracking-wider bg-white/5 border border-white/10 px-2 py-0.5 rounded text-slate-400">
            {category}
          </span>
          <h3 className="text-base font-extrabold text-white tracking-tight mt-2 line-clamp-1 group-hover:text-primary transition-colors">
            {title}
          </h3>
          <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed mt-2">{description}</p>
        </div>

        <div className="border-t border-white/5 pt-4 mt-4 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-1.5 font-mono">
            <Calendar className="h-3.5 w-3.5 text-primary" />
            <span>{formatDate(eventStart)}</span>
          </div>
          
          <Link
            to={linkTo || `/events/${_id}`}
            className="p-1.5 bg-slate-900 border border-white/10 hover:border-primary/50 text-slate-300 hover:text-primary rounded-lg transition-all"
          >
            <ChevronRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </div>
  );
};

export default EventCard;
