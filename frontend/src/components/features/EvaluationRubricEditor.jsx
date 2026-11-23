import React, { useState, useEffect } from 'react';
import api from '../../services/api';
import toast from 'react-hot-toast';

const EvaluationRubricEditor = ({ eventId, initialCriteria, onSave }) => {
  const defaultCriteria = [
    { name: 'Technical Implementation', weight: 30, description: '' },
    { name: 'Innovation & Novelty', weight: 25, description: '' },
    { name: 'Design & UX', weight: 25, description: '' },
    { name: 'Viability & Impact', weight: 20, description: '' }
  ];

  const [criteria, setCriteria] = useState(
    initialCriteria && initialCriteria.length > 0 ? initialCriteria : defaultCriteria
  );
  const [saving, setSaving] = useState(false);

  const totalWeight = criteria.reduce((sum, c) => sum + Number(c.weight || 0), 0);

  const handleAddRow = () => {
    setCriteria([...criteria, { name: '', weight: 0, description: '' }]);
  };

  const handleRemoveRow = (index) => {
    const newCriteria = [...criteria];
    newCriteria.splice(index, 1);
    setCriteria(newCriteria);
  };

  const handleChange = (index, field, value) => {
    const newCriteria = [...criteria];
    newCriteria[index][field] = field === 'weight' ? Number(value) : value;
    setCriteria(newCriteria);
  };

  const handleSave = async () => {
    if (!eventId || eventId === 'undefined') {
      toast.error('Invalid event ID');
      return;
    }

    if (totalWeight !== 100) {
      toast.error('Total weight must equal 100');
      return;
    }

    setSaving(true);
    try {
      await api.put(`/events/${eventId}/evaluation-criteria`, { criteria });
      toast.success('Evaluation rubric saved successfully');
      if (onSave) onSave(criteria);
    } catch (error) {
      console.error('Error saving rubric:', error);
      toast.error(error.response?.data?.message || 'Failed to save rubric');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="glass-card p-6 rounded-xl border border-white/10 bg-dashboard">
      <h3 className="text-xl font-bold text-white mb-4">Evaluation Rubric</h3>
      
      <div className="space-y-4">
        {criteria.map((c, index) => (
          <div key={index} className="flex flex-col md:flex-row gap-4 p-4 border border-white/5 rounded-lg bg-black/20">
            <div className="flex-1">
              <label className="block text-sm font-medium text-slate-400 mb-1">Criterion Name</label>
              <input
                type="text"
                value={c.name}
                onChange={(e) => handleChange(index, 'name', e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-indigo-500"
                placeholder="e.g. Code Quality"
              />
            </div>
            
            <div className="w-full md:w-32">
              <label className="block text-sm font-medium text-slate-400 mb-1">Weight (%)</label>
              <input
                type="number"
                min="0"
                max="100"
                value={c.weight}
                onChange={(e) => handleChange(index, 'weight', e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-indigo-500"
              />
            </div>
            
            <div className="flex-1">
              <label className="block text-sm font-medium text-slate-400 mb-1">Description</label>
              <input
                type="text"
                value={c.description}
                onChange={(e) => handleChange(index, 'description', e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-indigo-500"
                placeholder="Brief description..."
              />
            </div>

            <div className="flex items-end pb-1">
              <button
                type="button"
                onClick={() => handleRemoveRow(index)}
                className="p-2 text-slate-400 hover:text-red-400 transition-colors"
                title="Remove criterion"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-6 flex flex-col md:flex-row justify-between items-center gap-4">
        <button
          type="button"
          onClick={handleAddRow}
          className="text-indigo-400 hover:text-indigo-300 font-medium text-sm flex items-center gap-1 transition-colors"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
          </svg>
          Add Criterion
        </button>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="text-slate-400 text-sm">Total Weight:</span>
            <span className={`text-lg font-bold ${totalWeight === 100 ? 'text-green-400' : 'text-red-400'}`}>
              {totalWeight}%
            </span>
          </div>
          
          <button
            onClick={handleSave}
            disabled={saving}
            className="btn-primary bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-2 rounded-lg font-medium transition-colors disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Rubric'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default EvaluationRubricEditor;
