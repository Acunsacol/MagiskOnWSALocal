import axios, { AxiosError } from 'axios';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export const api = axios.create({
  baseURL: `${API_URL}/api`,
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
});

// Auto-attach JWT token
api.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('educaai_token');
    if (token) config.headers.Authorization = `Bearer ${token}`;

    const institution = localStorage.getItem('educaai_institution');
    if (institution) config.headers['x-institution'] = institution;
  }
  return config;
});

// Global error handling
api.interceptors.response.use(
  (res) => res,
  (err: AxiosError) => {
    if (err.response?.status === 401 && typeof window !== 'undefined') {
      localStorage.removeItem('educaai_token');
      localStorage.removeItem('educaai_user');
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

// Auth
export const authAPI = {
  login: (email: string, password: string, institution_slug: string) =>
    api.post('/auth/login', { email, password, institution_slug }),
  superLogin: (email: string, password: string) =>
    api.post('/auth/super-login', { email, password }),
  me: () => api.get('/auth/me'),
};

// Institutions
export const institutionsAPI = {
  list: () => api.get('/institutions'),
  create: (data: Record<string, unknown>) => api.post('/institutions', data),
  get: (slug: string) => api.get(`/institutions/${slug}`),
  update: (slug: string, data: Record<string, unknown>) => api.patch(`/institutions/${slug}`, data),
};

// Users
export const usersAPI = {
  list: (params?: Record<string, unknown>) => api.get('/users', { params }),
  create: (data: Record<string, unknown>) => api.post('/users', data),
  get: (id: string) => api.get(`/users/${id}`),
  update: (id: string, data: Record<string, unknown>) => api.patch(`/users/${id}`, data),
};

// Courses
export const coursesAPI = {
  list: (params?: Record<string, unknown>) => api.get('/courses', { params }),
  create: (data: Record<string, unknown>) => api.post('/courses', data),
  get: (id: string) => api.get(`/courses/${id}`),
  enroll: (id: string, student_ids: string[]) => api.post(`/courses/${id}/enroll`, { student_ids }),
  publish: (id: string, published: boolean) => api.patch(`/courses/${id}/publish`, { published }),
};

// Lessons
export const lessonsAPI = {
  list: (course_id: string) => api.get('/lessons', { params: { course_id } }),
  create: (data: Record<string, unknown>) => api.post('/lessons', data),
  get: (id: string) => api.get(`/lessons/${id}`),
  update: (id: string, data: Record<string, unknown>) => api.patch(`/lessons/${id}`, data),
};

// Games
export const gamesAPI = {
  start: (lesson_id: string, game_type?: string) => api.post('/games/start', { lesson_id, game_type }),
  complete: (sessionId: string, data: Record<string, unknown>) => api.post(`/games/${sessionId}/complete`, data),
  history: (student_id?: string) => api.get('/games/history', { params: { student_id } }),
  leaderboard: (lessonId: string) => api.get(`/games/leaderboard/${lessonId}`),
};

// AI
export const aiAPI = {
  chat: (message: string, context?: Record<string, unknown>) => api.post('/ai/chat', { message, context }),
  generatePlan: (data: Record<string, unknown>) => api.post('/ai/generate-plan', data),
  analyzeStudent: (student_id: string) => api.post('/ai/analyze-student', { student_id }),
};

// Logs
export const logsAPI = {
  student: (studentId: string, params?: Record<string, unknown>) =>
    api.get(`/logs/students/${studentId}`, { params }),
  teacher: (teacherId: string) => api.get(`/logs/teachers/${teacherId}`),
  summary: (studentId: string) => api.get(`/logs/summary/${studentId}`),
  logEvent: (data: Record<string, unknown>) => api.post('/logs/students', data),
};

// Admin
export const adminAPI = {
  dashboard: () => api.get('/admin/dashboard'),
  health: () => api.get('/admin/health'),
  updateInstitutionStatus: (slug: string, status: string) =>
    api.patch(`/admin/institutions/${slug}/status`, { status }),
};
