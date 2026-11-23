import React, { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import api from "../services/api";
import { toast } from "react-hot-toast";
import { Zap, CheckCircle, Sparkles, AlertTriangle, ArrowRight, HelpCircle } from "lucide-react";

const PublicFormView = () => {
  const { formId } = useParams();

  // States
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  
  const [answers, setAnswers] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const fetchFormDetails = async () => {
    try {
      setLoading(true);
      setErrorMsg("");
      const res = await api.get(`/forms/${formId}`);
      if (res.data && res.data.success) {
        setForm(res.data.form);
        // Initialize default empty answers map
        const initialAnswers = {};
        res.data.form.fields.forEach(f => {
          if (f.type === "checkbox") {
            initialAnswers[f.label] = [];
          } else {
            initialAnswers[f.label] = "";
          }
        });
        setAnswers(initialAnswers);
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || "This form could not be found or is not accepting responses.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFormDetails();
  }, [formId]);

  const handleInputChange = (fieldLabel, val) => {
    setAnswers(prev => ({
      ...prev,
      [fieldLabel]: val
    }));
  };

  const handleCheckboxChange = (fieldLabel, option, checked) => {
    const currentList = answers[fieldLabel] || [];
    let newList;
    if (checked) {
      newList = [...currentList, option];
    } else {
      newList = currentList.filter(o => o !== option);
    }
    handleInputChange(fieldLabel, newList);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg("");

    // Validate client-side
    for (const field of form.fields) {
      if (field.required) {
        const val = answers[field.label];
        if (val === undefined || val === "" || (Array.isArray(val) && val.length === 0)) {
          toast.error(`Please complete the required field: '${field.label}'`);
          return;
        }
      }
    }

    try {
      setSubmitting(true);
      const res = await api.post(`/forms/${formId}/respond`, { answers });
      if (res.data && res.data.success) {
        setSubmitted(true);
        toast.success("Response logged successfully!");
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || "Failed to submit responses.");
      toast.error("Submission failed.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-slate-950 text-white">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-500 border-t-transparent" />
      </div>
    );
  }

  if (errorMsg && !form) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-slate-950 px-4 text-white">
        <div className="w-full max-w-md glass-card border border-red-500/20 p-8 text-center space-y-4">
          <AlertTriangle className="h-12 w-12 text-red-500 mx-auto" />
          <h3 className="text-xl font-bold text-slate-100">Form Closed or Non-existent</h3>
          <p className="text-xs text-slate-400 leading-relaxed">{errorMsg}</p>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 border border-white/10 rounded-xl text-xs font-bold uppercase tracking-wider"
          >
            Go to Home
          </Link>
        </div>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-slate-950 px-4 text-white">
        <div className="w-full max-w-md glass-card border border-emerald-500/20 p-8 text-center space-y-6">
          <div className="h-14 w-14 rounded-full bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center mx-auto text-emerald-400">
            <CheckCircle className="h-8 w-8" />
          </div>
          <div className="space-y-2">
            <h3 className="text-2xl font-extrabold text-slate-100">Response Confirmed</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Your response to <strong>"{form?.title}"</strong> has been successfully captured. Thank you!
            </p>
          </div>
          <p className="text-[10px] text-slate-600 font-mono">Form reference: {formId}</p>
          <div className="pt-2">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 px-6 py-3 bg-gradient-to-r from-violet-600 to-emerald-500 rounded-xl text-xs font-bold uppercase tracking-wider text-white"
            >
              <span>Back to EventBuddy</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white relative overflow-hidden py-20 px-4">
      {/* Background gradients */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[600px] h-[600px] bg-violet-600/5 rounded-full blur-[120px] pointer-events-none" />

      <div className="max-w-2xl mx-auto space-y-8 relative z-10">
        
        {/* Header Branding */}
        <div className="flex justify-center mb-4">
          <Link to="/" className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-violet-600 to-emerald-500">
              <Zap className="h-4 w-4 text-white fill-white" />
            </div>
            <span className="font-bold text-xl tracking-tight">Event<span className="text-emerald-400 font-extrabold">Buddy</span></span>
          </Link>
        </div>

        {/* Form Card */}
        <div className="glass-card border border-white/10 p-8 sm:p-10 bg-slate-900/60 shadow-xl space-y-6">
          <div className="border-b border-white/5 pb-4">
            <h1 className="text-2xl font-black text-slate-100">{form?.title}</h1>
            {form?.description && (
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">{form.description}</p>
            )}
            <p className="text-[9px] uppercase tracking-wider font-bold text-slate-500 mt-3">Event Cohort: {form?.event?.title}</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            {form?.fields.map((field, idx) => (
              <div key={field._id || idx} className="space-y-2">
                <label className="block text-xs font-semibold text-slate-200">
                  {field.label} {field.required && <span className="text-red-400">*</span>}
                </label>

                {/* TEXT INPUT */}
                {field.type === "text" && (
                  <input
                    type="text"
                    required={field.required}
                    placeholder={field.placeholder || ""}
                    value={answers[field.label] || ""}
                    onChange={(e) => handleInputChange(field.label, e.target.value)}
                    className="w-full bg-slate-950 border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                )}

                {/* EMAIL INPUT */}
                {field.type === "email" && (
                  <input
                    type="email"
                    required={field.required}
                    placeholder={field.placeholder || "john@example.com"}
                    value={answers[field.label] || ""}
                    onChange={(e) => handleInputChange(field.label, e.target.value)}
                    className="w-full bg-slate-950 border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                )}

                {/* LONG TEXTAREA */}
                {field.type === "textarea" && (
                  <textarea
                    rows={4}
                    required={field.required}
                    placeholder={field.placeholder || ""}
                    value={answers[field.label] || ""}
                    onChange={(e) => handleInputChange(field.label, e.target.value)}
                    className="w-full bg-slate-950 border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                )}

                {/* DROPDOWN SELECT */}
                {field.type === "dropdown" && (
                  <select
                    required={field.required}
                    value={answers[field.label] || ""}
                    onChange={(e) => handleInputChange(field.label, e.target.value)}
                    className="w-full bg-slate-950 border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  >
                    <option value="" disabled className="text-slate-600">Select option...</option>
                    {field.options.map((opt, i) => (
                      <option key={i} value={opt} className="bg-slate-900 text-white">{opt}</option>
                    ))}
                  </select>
                )}

                {/* RADIO BUTTONS (SINGLE SELECT) */}
                {field.type === "radio" && (
                  <div className="flex flex-col gap-2 bg-slate-950/40 p-3 rounded-xl border border-white/5">
                    {field.options.map((opt, i) => (
                      <label key={i} className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer hover:text-white">
                        <input
                          type="radio"
                          name={`radio-field-${idx}`}
                          required={field.required}
                          value={opt}
                          checked={answers[field.label] === opt}
                          onChange={() => handleInputChange(field.label, opt)}
                          className="border-white/10 bg-slate-950 text-emerald-500 focus:ring-0 cursor-pointer"
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                )}

                {/* CHECKBOXES (MULTIPLE SELECT) */}
                {field.type === "checkbox" && (
                  <div className="flex flex-col gap-2 bg-slate-950/40 p-3 rounded-xl border border-white/5">
                    {field.options.map((opt, i) => (
                      <label key={i} className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer hover:text-white">
                        <input
                          type="checkbox"
                          value={opt}
                          checked={(answers[field.label] || []).includes(opt)}
                          onChange={(e) => handleCheckboxChange(field.label, opt, e.target.checked)}
                          className="rounded border-white/10 bg-slate-950 text-emerald-500 focus:ring-0 cursor-pointer"
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            ))}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 bg-gradient-to-r from-violet-600 to-emerald-500 hover:opacity-95 text-white font-bold rounded-xl text-xs uppercase tracking-wider disabled:opacity-50 flex items-center justify-center gap-1.5 shadow-md shadow-violet-600/10"
            >
              <span>{submitting ? "Submitting response..." : "Submit Form Response"}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default PublicFormView;
