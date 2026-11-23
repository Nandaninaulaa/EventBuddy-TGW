import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../services/api';
import Navbar from '../components/layout/Navbar';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import StatusBadge from '../components/ui/StatusBadge';
import EmptyState from '../components/ui/EmptyState';
import { User, Calendar, MapPin, Shield, Code2, ExternalLink, GitBranch, Globe, Users } from 'lucide-react';

const PublicProfile = () => {
  const { userId } = useParams();
  const [profile, setProfile] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchProfileData = async () => {
      try {
        setLoading(true);
        const [profileRes, historyRes] = await Promise.all([
          api.get(`/auth/users/${userId}/public`),
          api.get(`/auth/users/${userId}/history`)
        ]);
        
        if (profileRes.data.success) {
          setProfile(profileRes.data.user);
        }
        if (historyRes.data.success) {
          setHistory(historyRes.data.registrations);
        }
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load profile');
      } finally {
        setLoading(false);
      }
    };

    if (userId) {
      fetchProfileData();
    }
  }, [userId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-dashboard">
        <Navbar />
        <div className="pt-24 flex justify-center">
          <LoadingSpinner />
        </div>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="min-h-screen bg-dashboard">
        <Navbar />
        <div className="max-w-4xl mx-auto pt-24 px-4 sm:px-6 lg:px-8">
          <EmptyState
            icon={User}
            title="Profile Not Found"
            message={error || "We couldn't find the user you're looking for."}
          />
        </div>
      </div>
    );
  }

  // Get initials for avatar fallback
  const getInitials = (name) => {
    if (!name) return '?';
    return name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
  };

  return (
    <div className="min-h-screen bg-dashboard text-primary pb-12">
      <Navbar />
      
      <main className="max-w-4xl mx-auto pt-24 px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {/* Sidebar - Profile Info */}
          <div className="md:col-span-1 space-y-6">
            <div className="glass-card p-6 rounded-xl flex flex-col items-center text-center">
              <div className="w-32 h-32 rounded-full overflow-hidden mb-4 border-4 border-gray-800 bg-gray-800 flex items-center justify-center relative shadow-lg">
                {profile.avatar ? (
                  <img src={profile.avatar} alt={profile.name} className="w-full h-full object-cover" />
                ) : (
                  <span className="text-4xl font-bold text-gray-400">{getInitials(profile.name)}</span>
                )}
              </div>
              
              <h1 className="text-2xl font-bold text-white mb-1">{profile.name}</h1>
              
              <div className="flex items-center gap-2 mb-4 text-gray-400">
                <Shield className="w-4 h-4" />
                <span className="capitalize text-sm">{profile.role}</span>
              </div>
              
              {profile.lookingForTeam && (
                <div className="w-full bg-blue-900/30 text-blue-400 border border-blue-900/50 py-2 px-3 rounded-lg flex items-center justify-center gap-2 text-sm font-medium">
                  <Users className="w-4 h-4" />
                  Looking for Team
                </div>
              )}
            </div>

            {(profile.skills && profile.skills.length > 0) && (
              <div className="glass-card p-6 rounded-xl">
                <h2 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                  <Code2 className="w-5 h-5 text-gray-400" />
                  Skills
                </h2>
                <div className="flex flex-wrap gap-2">
                  {profile.skills.map((skill, index) => (
                    <span 
                      key={index} 
                      className="px-3 py-1 bg-gray-800/50 border border-gray-700 rounded-full text-sm text-gray-300"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Main Content */}
          <div className="md:col-span-2 space-y-8">
            {/* About / Bio */}
            {profile.bio && (
              <div className="glass-card p-6 rounded-xl">
                <h2 className="text-xl font-semibold text-white mb-4">About</h2>
                <p className="text-gray-300 whitespace-pre-line leading-relaxed">
                  {profile.bio}
                </p>
              </div>
            )}

            {/* Hackathon History */}
            <div>
              <h2 className="text-xl font-semibold text-white mb-4 flex items-center gap-2">
                <GitBranch className="w-5 h-5 text-gray-400" />
                Hackathon History
              </h2>
              
              {history.length === 0 ? (
                <div className="glass-card p-8 rounded-xl text-center">
                  <p className="text-gray-400">No hackathon history to show yet.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {history.filter(reg => reg.event && reg.event._id).map((reg) => (
                    <div key={reg._id} className="glass-card p-5 rounded-xl hover:bg-gray-800/50 transition-colors border border-gray-800">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-start gap-4">
                          <div className="w-12 h-12 rounded-lg bg-gray-800 flex items-center justify-center overflow-hidden flex-shrink-0">
                            {reg.event?.bannerUrl ? (
                              <img src={reg.event.bannerUrl} alt={reg.event.title} className="w-full h-full object-cover" />
                            ) : (
                              <Calendar className="w-6 h-6 text-gray-500" />
                            )}
                          </div>
                          <div>
                            <Link to={`/events/${reg.event._id}`} className="text-lg font-medium text-white hover:text-blue-400 transition-colors">
                              {reg.event?.title || 'Unknown Event'}
                            </Link>
                            <div className="flex flex-wrap items-center gap-3 mt-1 text-sm text-gray-400">
                              <span>{reg.event?.category || 'Hackathon'}</span>
                              <span>•</span>
                              <span>
                                {reg.event?.eventStart ? new Date(reg.event.eventStart).toLocaleDateString() : 'TBD'}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="flex sm:flex-col items-center sm:items-end justify-between">
                          <StatusBadge status={reg.event?.status || 'upcoming'} />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default PublicProfile;
