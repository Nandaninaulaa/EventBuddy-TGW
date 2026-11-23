import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import { Sparkles, Calendar } from 'lucide-react';

const RecommendedEvents = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user?.role !== 'participant') {
      setLoading(false);
      return;
    }

    const fetchRecommendations = async () => {
      try {
        const response = await api.get('/events/recommended');
        setEvents(response.data.events || []);
      } catch (error) {
        console.error('Failed to fetch recommended events:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchRecommendations();
  }, [user]);

  if (user?.role !== 'participant') return null;
  if (loading) return <div className="animate-pulse h-48 bg-gray-800 rounded-xl"></div>;

  if (events.length === 0) {
    return (
      <div className="glass-card p-6 text-center">
        <Sparkles className="w-12 h-12 text-emerald-400 mx-auto mb-3" />
        <h3 className="text-xl font-bold text-gray-100 mb-2">No recommendations yet</h3>
        <p className="text-gray-400 mb-4">
          Complete your profile and add skills to get personalised event recommendations
        </p>
        <button 
          onClick={() => navigate('/profile')} 
          className="btn-primary"
        >
          Update Profile
        </button>
      </div>
    );
  }

  return (
    <div className="mb-8">
      <div className="flex items-center gap-2 mb-4">
        <Sparkles className="w-6 h-6 text-emerald-400" />
        <h2 className="text-2xl font-bold text-gray-100">Recommended For You</h2>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {events.map(event => (
          <div 
            key={event._id} 
            className="glass-card overflow-hidden hover:border-emerald-500/30 transition-all cursor-pointer group"
            onClick={() => navigate(`/events/${event._id}`)}
          >
            <div className="h-24 bg-gradient-to-r from-emerald-600/20 to-teal-900/40 relative">
              <span className="absolute top-3 right-3 bg-gray-900/80 text-emerald-400 text-xs font-semibold px-2 py-1 rounded border border-emerald-500/20 capitalize">
                {event.category}
              </span>
            </div>
            <div className="p-5">
              <h3 className="text-lg font-bold text-gray-100 mb-2 group-hover:text-emerald-400 transition-colors line-clamp-1">
                {event.title}
              </h3>
              <div className="flex items-center text-sm text-gray-400 mb-4">
                <Calendar className="w-4 h-4 mr-2" />
                {new Date(event.eventStart).toLocaleDateString(undefined, { 
                  month: 'short', day: 'numeric', year: 'numeric' 
                })}
              </div>
              <div className="flex items-center justify-between border-t border-gray-700/50 pt-4 mt-2">
                <span className="text-xs text-gray-500">Match relevance</span>
                <div className="flex gap-1">
                  {[...Array(5)].map((_, i) => (
                    <div 
                      key={i} 
                      className={`w-1.5 h-1.5 rounded-full ${i < Math.min(5, event.relevanceScore || 1) ? 'bg-emerald-400' : 'bg-gray-700'}`}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default RecommendedEvents;
