import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isOwnerUser,
  OperationType,
} from '../firebase';
import { initialPortfolioState } from '../data/initialPortfolio';
import {
  BlogPost,
  CertificationItem,
  ContactMessage,
  PortfolioState,
  ProfileData,
  ProjectItem,
  SkillItem,
} from '../types/portfolio';
import { Language } from '../i18n/translations';

const THEME_KEY = 'gehad_portfolio_theme';
const LANG_KEY = 'gehad_portfolio_lang';

const clampStr = (value: string, maxLen: number, fallback = ''): string => {
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLen);
};

const makeSafeId = (prefix: string): string =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

interface PortfolioContextValue {
  portfolio: PortfolioState;
  isDark: boolean;
  toggleTheme: () => void;
  lang: Language;
  toggleLanguage: () => void;
  unreadMessages: number;
  authReady: boolean;
  authUser: User | null;
  isAdmin: boolean;
  signInWithGoogle: () => Promise<User>;
  logoutAdmin: () => Promise<void>;
  updateProfile: (profile: ProfileData) => Promise<void>;
  addProject: (project: Omit<ProjectItem, 'id'>) => Promise<void>;
  updateProject: (project: ProjectItem) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
  addSkill: (skill: Omit<SkillItem, 'id'>) => Promise<void>;
  deleteSkill: (id: string) => Promise<void>;
  addCertification: (cert: Omit<CertificationItem, 'id'>) => Promise<void>;
  deleteCertification: (id: string) => Promise<void>;
  addPost: (post: Omit<BlogPost, 'id'>) => Promise<void>;
  updatePost: (post: BlogPost) => Promise<void>;
  deletePost: (id: string) => Promise<void>;
  submitMessage: (msg: Omit<ContactMessage, 'id' | 'createdAt' | 'read'>) => Promise<void>;
  toggleMessageRead: (id: string) => Promise<void>;
  deleteMessage: (id: string) => Promise<void>;
  resetDefaults: () => Promise<void>;
}

const PortfolioContext = createContext<PortfolioContextValue | null>(null);

const buildProfilePayload = (profile: ProfileData) => ({
  firstName: clampStr(profile.firstName, 80, initialPortfolioState.profile.firstName),
  lastName: clampStr(profile.lastName, 80, initialPortfolioState.profile.lastName),
  roleTitle: clampStr(profile.roleTitle, 200, initialPortfolioState.profile.roleTitle),
  bio: clampStr(profile.bio, 1000, initialPortfolioState.profile.bio),
  aboutSummary: clampStr(
    profile.aboutSummary,
    3000,
    initialPortfolioState.profile.aboutSummary
  ),
  education: clampStr(profile.education, 200, initialPortfolioState.profile.education),
  institution: clampStr(
    profile.institution,
    200,
    initialPortfolioState.profile.institution
  ),
  educationDuration: clampStr(
    profile.educationDuration,
    100,
    initialPortfolioState.profile.educationDuration
  ),
  location: clampStr(profile.location, 150, initialPortfolioState.profile.location),
  languages: clampStr(profile.languages, 200, initialPortfolioState.profile.languages),
  strengths: clampStr(profile.strengths, 200, initialPortfolioState.profile.strengths),
  availability: clampStr(
    profile.availability,
    200,
    initialPortfolioState.profile.availability
  ),
  email: clampStr(profile.email, 160, initialPortfolioState.profile.email),
  phone: clampStr(profile.phone, 60, initialPortfolioState.profile.phone),
  whatsapp: clampStr(profile.whatsapp, 60, initialPortfolioState.profile.whatsapp),
  githubUrl: profile.githubUrl.trim().slice(0, 500),
  linkedinUrl: profile.linkedinUrl.trim().slice(0, 500),
  portraitUrl: profile.portraitUrl.trim().slice(0, 400000),
  cvUrl: profile.cvUrl.trim().slice(0, 400000),
  updatedAt: serverTimestamp(),
});

export const PortfolioProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [profile, setProfile] = useState<ProfileData>(initialPortfolioState.profile);
  const [projects, setProjects] = useState<ProjectItem[]>(initialPortfolioState.projects);
  const [skills, setSkills] = useState<SkillItem[]>(initialPortfolioState.skills);
  const [certifications, setCertifications] = useState<CertificationItem[]>(
    initialPortfolioState.certifications
  );
  const [posts, setPosts] = useState<BlogPost[]>(initialPortfolioState.posts);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [isRemoteSeeded, setIsRemoteSeeded] = useState(false);

  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const seedingRef = useRef(false);

  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const savedTheme = localStorage.getItem(THEME_KEY);
      if (savedTheme === 'light') return false;
    } catch {
      // ignore storage errors
    }
    return true;
  });

  const [lang, setLang] = useState<Language>(() => {
    try {
      const savedLang = localStorage.getItem(LANG_KEY);
      if (savedLang === 'ar' || savedLang === 'en') return savedLang;
    } catch {
      // ignore storage errors
    }
    return 'en';
  });

  const isAdmin = isOwnerUser(authUser);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [isDark]);

  // Sync lang and dir on <html>
  useEffect(() => {
    const root = document.documentElement;
    root.lang = lang;
    root.dir = lang === 'ar' ? 'rtl' : 'ltr';
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch {
      // ignore storage errors
    }
  }, [lang]);

  // Listen to Firebase Authentication state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setAuthUser(firebaseUser);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Seed default portfolio data into Firestore once when admin logs in on a fresh database
  useEffect(() => {
    if (!authReady || !isAdmin || seedingRef.current) return;

    const ensureSeeded = async () => {
      seedingRef.current = true;
      try {
        const profileSnap = await getDoc(doc(db, 'portfolio', 'profile'));
        if (profileSnap.exists()) {
          setIsRemoteSeeded(true);
          return;
        }

        const batch = writeBatch(db);
        batch.set(
          doc(db, 'portfolio', 'profile'),
          buildProfilePayload(initialPortfolioState.profile)
        );

        initialPortfolioState.projects.forEach((p, idx) => {
          batch.set(doc(db, 'projects', p.id), {
            title: p.title,
            category: p.category,
            summary: p.summary,
            description: p.description,
            stack: p.stack.slice(0, 15),
            year: p.year,
            repoUrl: p.repoUrl,
            liveUrl: p.liveUrl,
            featured: p.featured,
            imageUrl: p.imageUrl || '',
            gallery: (p.gallery || []).slice(0, 15),
            sortOrder: idx,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });

        initialPortfolioState.skills.forEach((s, idx) => {
          batch.set(doc(db, 'skills', s.id), {
            name: s.name,
            category: s.category,
            level: s.level,
            sortOrder: idx,
            createdAt: serverTimestamp(),
          });
        });

        initialPortfolioState.certifications.forEach((c, idx) => {
          batch.set(doc(db, 'certifications', c.id), {
            title: c.title,
            issuer: c.issuer,
            period: c.period,
            focus: c.focus,
            category: c.category,
            sortOrder: idx,
            createdAt: serverTimestamp(),
          });
        });

        initialPortfolioState.posts.forEach((post) => {
          batch.set(doc(db, 'posts', post.id), {
            title: post.title,
            category: post.category,
            date: post.date,
            readTime: post.readTime,
            excerpt: post.excerpt,
            content: post.content,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });

        await batch.commit();
        setIsRemoteSeeded(true);
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'portfolio/profile');
      } finally {
        seedingRef.current = false;
      }
    };

    void ensureSeeded();
  }, [authReady, isAdmin]);

  // Real-time public listeners for portfolio profile, projects, skills, certifications, posts
  useEffect(() => {
    const unsubProfile = onSnapshot(
      doc(db, 'portfolio', 'profile'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<ProfileData>;
          setIsRemoteSeeded(true);
          setProfile({
            ...initialPortfolioState.profile,
            ...data,
            portraitUrl:
              data.portraitUrl || initialPortfolioState.profile.portraitUrl,
            cvUrl: data.cvUrl ?? '',
          });
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'portfolio/profile');
      }
    );

    const unsubProjects = onSnapshot(
      query(collection(db, 'projects'), orderBy('sortOrder', 'asc'), limit(50)),
      (snap) => {
        if (!snap.empty || isRemoteSeeded) {
          const list: ProjectItem[] = snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              title: String(data.title || ''),
              category: data.category,
              summary: String(data.summary || ''),
              description: String(data.description || ''),
              stack: Array.isArray(data.stack) ? data.stack.map(String) : [],
              year: String(data.year || ''),
              repoUrl: String(data.repoUrl || ''),
              liveUrl: String(data.liveUrl || ''),
              featured: Boolean(data.featured),
              imageUrl: data.imageUrl ? String(data.imageUrl) : undefined,
              gallery:
                Array.isArray(data.gallery) && data.gallery.length > 0
                  ? data.gallery.map(String)
                  : undefined,
            };
          });
          setProjects(list);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'projects');
      }
    );

    const unsubSkills = onSnapshot(
      query(collection(db, 'skills'), orderBy('sortOrder', 'asc'), limit(100)),
      (snap) => {
        if (!snap.empty || isRemoteSeeded) {
          const list: SkillItem[] = snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              name: String(data.name || ''),
              category: data.category,
              level: Number(data.level ?? 80),
            };
          });
          setSkills(list);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'skills');
      }
    );

    const unsubCerts = onSnapshot(
      query(collection(db, 'certifications'), orderBy('sortOrder', 'asc'), limit(50)),
      (snap) => {
        if (!snap.empty || isRemoteSeeded) {
          const list: CertificationItem[] = snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              title: String(data.title || ''),
              issuer: String(data.issuer || ''),
              period: String(data.period || ''),
              focus: String(data.focus || ''),
              category: data.category,
            };
          });
          setCertifications(list);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'certifications');
      }
    );

    const unsubPosts = onSnapshot(
      query(collection(db, 'posts'), orderBy('createdAt', 'desc'), limit(50)),
      (snap) => {
        if (!snap.empty || isRemoteSeeded) {
          const list: BlogPost[] = snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              title: String(data.title || ''),
              category: String(data.category || ''),
              date: String(data.date || ''),
              readTime: String(data.readTime || ''),
              excerpt: String(data.excerpt || ''),
              content: String(data.content || ''),
            };
          });
          setPosts(list);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'posts');
      }
    );

    return () => {
      unsubProfile();
      unsubProjects();
      unsubSkills();
      unsubCerts();
      unsubPosts();
    };
  }, [isRemoteSeeded]);

  // Admin-only real-time listener for Contact Messages Inbox
  useEffect(() => {
    if (!authReady || !isAdmin) {
      setMessages([]);
      return;
    }

    const messagesQuery = query(
      collection(db, 'messages'),
      orderBy('createdAt', 'desc'),
      limit(100)
    );

    const unsubMessages = onSnapshot(
      messagesQuery,
      (snap) => {
        const list: ContactMessage[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name || ''),
            email: String(data.email || ''),
            subject: String(data.subject || ''),
            message: String(data.message || ''),
            createdAt: String(data.createdDate || ''),
            read: Boolean(data.read),
          };
        });
        setMessages(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'messages');
      }
    );

    return () => unsubMessages();
  }, [authReady, isAdmin]);

  const signInWithGoogle = async (): Promise<User> => {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  };

  const logoutAdmin = async () => {
    await signOut(auth);
  };

  const updateProfile = async (nextProfile: ProfileData) => {
    const path = 'portfolio/profile';
    try {
      await setDoc(doc(db, 'portfolio', 'profile'), buildProfilePayload(nextProfile));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };

  const addProject = async (project: Omit<ProjectItem, 'id'>) => {
    const id = makeSafeId('proj');
    const path = `projects/${id}`;
    try {
      await setDoc(doc(db, 'projects', id), {
        title: clampStr(project.title, 160, 'Untitled Project'),
        category: project.category,
        summary: clampStr(project.summary, 600, project.title),
        description: clampStr(project.description || project.summary, 4000, project.summary),
        stack: project.stack.map((s) => clampStr(s, 60)).filter(Boolean).slice(0, 15),
        year: clampStr(project.year, 60, '2026'),
        repoUrl: project.repoUrl.trim().slice(0, 500),
        liveUrl: project.liveUrl.trim().slice(0, 500),
        featured: Boolean(project.featured),
        imageUrl: (project.imageUrl || '').trim().slice(0, 400000),
        gallery: (project.gallery || []).slice(0, 15),
        sortOrder: -Date.now(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  const updateProject = async (updated: ProjectItem) => {
    const path = `projects/${updated.id}`;
    try {
      await updateDoc(doc(db, 'projects', updated.id), {
        title: clampStr(updated.title, 160, 'Untitled Project'),
        category: updated.category,
        summary: clampStr(updated.summary, 600, updated.title),
        description: clampStr(updated.description || updated.summary, 4000, updated.summary),
        stack: updated.stack.map((s) => clampStr(s, 60)).filter(Boolean).slice(0, 15),
        year: clampStr(updated.year, 60, '2026'),
        repoUrl: updated.repoUrl.trim().slice(0, 500),
        liveUrl: updated.liveUrl.trim().slice(0, 500),
        featured: Boolean(updated.featured),
        imageUrl: (updated.imageUrl || '').trim().slice(0, 400000),
        gallery: (updated.gallery || []).slice(0, 15),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const deleteProject = async (id: string) => {
    const path = `projects/${id}`;
    try {
      await deleteDoc(doc(db, 'projects', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const addSkill = async (skill: Omit<SkillItem, 'id'>) => {
    const id = makeSafeId('sk');
    const path = `skills/${id}`;
    try {
      await setDoc(doc(db, 'skills', id), {
        name: clampStr(skill.name, 100, 'Skill'),
        category: skill.category,
        level: Math.min(100, Math.max(0, Number(skill.level) || 80)),
        sortOrder: Date.now(),
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  const deleteSkill = async (id: string) => {
    const path = `skills/${id}`;
    try {
      await deleteDoc(doc(db, 'skills', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const addCertification = async (cert: Omit<CertificationItem, 'id'>) => {
    const id = makeSafeId('cert');
    const path = `certifications/${id}`;
    try {
      await setDoc(doc(db, 'certifications', id), {
        title: clampStr(cert.title, 180, 'Certification'),
        issuer: clampStr(cert.issuer, 180, 'Institute'),
        period: clampStr(cert.period, 80, 'Completed'),
        focus: clampStr(cert.focus, 1000, cert.issuer),
        category: cert.category,
        sortOrder: -Date.now(),
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  const deleteCertification = async (id: string) => {
    const path = `certifications/${id}`;
    try {
      await deleteDoc(doc(db, 'certifications', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const addPost = async (post: Omit<BlogPost, 'id'>) => {
    const id = makeSafeId('post');
    const path = `posts/${id}`;
    try {
      await setDoc(doc(db, 'posts', id), {
        title: clampStr(post.title, 200, 'Article'),
        category: clampStr(post.category, 100, 'Engineering'),
        date: clampStr(post.date, 60, new Date().toISOString().slice(0, 10)),
        readTime: clampStr(post.readTime, 60, '4 min read'),
        excerpt: clampStr(post.excerpt, 800, post.title),
        content: clampStr(post.content || post.excerpt, 15000, post.excerpt),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  const updatePost = async (updated: BlogPost) => {
    const path = `posts/${updated.id}`;
    try {
      await updateDoc(doc(db, 'posts', updated.id), {
        title: clampStr(updated.title, 200, 'Article'),
        category: clampStr(updated.category, 100, 'Engineering'),
        date: clampStr(updated.date, 60, new Date().toISOString().slice(0, 10)),
        readTime: clampStr(updated.readTime, 60, '4 min read'),
        excerpt: clampStr(updated.excerpt, 800, updated.title),
        content: clampStr(updated.content || updated.excerpt, 15000, updated.excerpt),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const deletePost = async (id: string) => {
    const path = `posts/${id}`;
    try {
      await deleteDoc(doc(db, 'posts', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const submitMessage = async (
    msg: Omit<ContactMessage, 'id' | 'createdAt' | 'read'>
  ) => {
    const id = makeSafeId('msg');
    const path = `messages/${id}`;
    try {
      await setDoc(doc(db, 'messages', id), {
        name: clampStr(msg.name, 120, 'Visitor'),
        email: clampStr(msg.email, 160),
        subject: clampStr(msg.subject, 200, 'Portfolio Inquiry'),
        message: clampStr(msg.message, 4000, '-'),
        createdDate: new Date().toISOString().slice(0, 10),
        read: false,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  const toggleMessageRead = async (id: string) => {
    const target = messages.find((m) => m.id === id);
    if (!target) return;
    const path = `messages/${id}`;
    try {
      await updateDoc(doc(db, 'messages', id), {
        read: !target.read,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const deleteMessage = async (id: string) => {
    const path = `messages/${id}`;
    try {
      await deleteDoc(doc(db, 'messages', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const resetDefaults = async () => {
    try {
      const batch = writeBatch(db);
      const colNames = ['projects', 'skills', 'certifications', 'posts'] as const;
      for (const colName of colNames) {
        const snap = await getDocs(collection(db, colName));
        snap.docs.forEach((d) => batch.delete(d.ref));
      }

      batch.set(
        doc(db, 'portfolio', 'profile'),
        buildProfilePayload(initialPortfolioState.profile)
      );

      initialPortfolioState.projects.forEach((p, idx) => {
        batch.set(doc(db, 'projects', p.id), {
          title: p.title,
          category: p.category,
          summary: p.summary,
          description: p.description,
          stack: p.stack.slice(0, 15),
          year: p.year,
          repoUrl: p.repoUrl,
          liveUrl: p.liveUrl,
          featured: p.featured,
          imageUrl: p.imageUrl || '',
          gallery: (p.gallery || []).slice(0, 15),
          sortOrder: idx,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      initialPortfolioState.skills.forEach((s, idx) => {
        batch.set(doc(db, 'skills', s.id), {
          name: s.name,
          category: s.category,
          level: s.level,
          sortOrder: idx,
          createdAt: serverTimestamp(),
        });
      });

      initialPortfolioState.certifications.forEach((c, idx) => {
        batch.set(doc(db, 'certifications', c.id), {
          title: c.title,
          issuer: c.issuer,
          period: c.period,
          focus: c.focus,
          category: c.category,
          sortOrder: idx,
          createdAt: serverTimestamp(),
        });
      });

      initialPortfolioState.posts.forEach((post) => {
        batch.set(doc(db, 'posts', post.id), {
          title: post.title,
          category: post.category,
          date: post.date,
          readTime: post.readTime,
          excerpt: post.excerpt,
          content: post.content,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'portfolio/profile');
    }
  };

  const portfolio: PortfolioState = {
    profile,
    certifications,
    projects,
    skills,
    posts,
    messages,
  };

  const unreadMessages = messages.filter((m) => !m.read).length;

  return (
    <PortfolioContext.Provider
      value={{
        portfolio,
        isDark,
        toggleTheme: () => setIsDark((prev) => !prev),
        lang,
        toggleLanguage: () => setLang((prev) => (prev === 'en' ? 'ar' : 'en')),
        unreadMessages,
        authReady,
        authUser,
        isAdmin,
        signInWithGoogle,
        logoutAdmin,
        updateProfile,
        addProject,
        updateProject,
        deleteProject,
        addSkill,
        deleteSkill,
        addCertification,
        deleteCertification,
        addPost,
        updatePost,
        deletePost,
        submitMessage,
        toggleMessageRead,
        deleteMessage,
        resetDefaults,
      }}
    >
      {children}
    </PortfolioContext.Provider>
  );
};

export const usePortfolio = (): PortfolioContextValue => {
  const ctx = useContext(PortfolioContext);
  if (!ctx) {
    throw new Error('usePortfolio must be used within a PortfolioProvider');
  }
  return ctx;
};
