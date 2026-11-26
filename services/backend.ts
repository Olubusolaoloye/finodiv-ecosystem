import { api as convexApi } from '../convex/_generated/api';
import type { Id } from '../convex/_generated/dataModel';
import { WalletBinding, PaymentRecord, CertificateNFT, PaymentMethod, Course } from '../types';
import { COURSES } from '../constants';
import { convex } from './convex';
import { sessionToken } from './session';

// ── Convex → UI mappers ───────────────────────────────────────────────────────

function convexCourseToUI(row: any): Course {
  return {
    id: row._id as string,
    title: row.title,
    description: row.description,
    instructor: row.instructorName,
    price: row.price,
    category: row.category,
    level: row.level,
    duration: row.duration,
    image: row.imageUrl || '',
    rating: row.rating,
    niche: row.niche || row.category,
  };
}

function convexCertToUI(row: any): CertificateNFT {
  return {
    id: row._id as string,
    userId: row.userId,
    walletAddress: row.walletAddress || '',
    courseId: row.courseId as string,
    tokenId: row.tokenId,
    txHash: row.txHash,
    status: row.status as 'unclaimed' | 'minting' | 'minted',
    issuedAt: row.issuedAt ? new Date(row.issuedAt).toISOString() : undefined,
  };
}

// ── LocalStorage fallback (wallet-only / demo users) ────────────────────────

const LS = {
  WALLETS: 'finodiv_wallets',
  PAYMENTS: 'finodiv_payments',
  CERTS: 'finodiv_certs',
};

function lsLoad<T>(key: string, def: T): T {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : def; } catch { return def; }
}
function lsSave(key: string, data: any) { localStorage.setItem(key, JSON.stringify(data)); }

// Real accounts have UUID ids; demo and wallet-only users do not.
const isUUID = (id: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

// ── BackendService ────────────────────────────────────────────────────────────
// Server calls send the session token; the backend works out who is asking.

class BackendService {

  // --- Courses ---

  async getCourses(): Promise<Course[]> {
    try {
      const data = await convex.query(convexApi.courses.listPublished, {});
      return data.length ? data.map(convexCourseToUI) : [...COURSES];
    } catch {
      return [...COURSES];
    }
  }

  // --- Jobs ---

  /** Ids of the jobs the signed-in person has applied to. */
  async getUserApplications(): Promise<string[]> {
    const token = sessionToken();
    if (!token) return [];
    try {
      const apps = await convex.query(convexApi.jobs.getApplicationsForUser, { sessionToken: token });
      return apps.map(a => a.jobId as string);
    } catch {
      return [];
    }
  }

  // --- Wallet binding (stored on the profile) ---

  async generateBindingNonce(userId: string): Promise<string> {
    const nonce = Math.random().toString(36).substr(2, 9);
    return `Sign to bind your wallet to FINODIV account ${userId}. Nonce: ${nonce}`;
  }

  async bindWallet(userId: string, address: string, _signature: string): Promise<WalletBinding> {
    const binding: WalletBinding = { userId, address, chainId: 56, boundAt: new Date().toISOString(), isPrimary: true };
    const token = sessionToken();
    if (isUUID(userId) && token) {
      await convex.mutation(convexApi.profiles.setWallet, { sessionToken: token, walletAddress: address });
    } else {
      const wallets = lsLoad<any[]>(LS.WALLETS, []);
      const idx = wallets.findIndex((w: any) => w.userId === userId);
      if (idx >= 0) wallets[idx] = binding; else wallets.push(binding);
      lsSave(LS.WALLETS, wallets);
    }
    return binding;
  }

  async getBinding(userId: string): Promise<WalletBinding | undefined> {
    const token = sessionToken();
    if (isUUID(userId) && token) {
      try {
        const profile = await convex.query(convexApi.profiles.me, { sessionToken: token });
        if (!profile?.walletAddress) return undefined;
        return { userId, address: profile.walletAddress, chainId: 56, boundAt: '', isPrimary: true };
      } catch {
        return undefined;
      }
    }
    const wallets = lsLoad<any[]>(LS.WALLETS, []);
    return wallets.find((w: any) => w.userId === userId);
  }

  // --- Payments ---

  async initiatePayment(userId: string, courseId: string, method: PaymentMethod, amount: number): Promise<PaymentRecord> {
    const token = sessionToken();
    if (isUUID(userId) && token) {
      try {
        const ref = method === 'fiat_paystack'
          ? `FINO-${Math.random().toString(36).substr(2, 6).toUpperCase()}`
          : undefined;
        const id = await convex.mutation(convexApi.payments.create, {
          sessionToken: token,
          courseId: courseId as Id<'courses'>,
          amount,
          method,
          reference: ref,
        });
        return {
          id: id as string,
          userId,
          courseId,
          method,
          amount,
          status: 'pending',
          reference: ref,
          createdAt: new Date().toISOString(),
        };
      } catch (e) {
        console.error('initiatePayment:', e);
      }
    }
    return this._mockPayment(userId, courseId, method, amount);
  }

  private _mockPayment(userId: string, courseId: string, method: PaymentMethod, amount: number): PaymentRecord {
    const p: PaymentRecord = {
      id: `pay_${Math.random().toString(36).substr(2, 9)}`,
      userId, courseId, method, amount,
      status: 'pending',
      createdAt: new Date().toISOString(),
      reference: method === 'fiat_paystack' ? `FINO-${Math.random().toString(36).substr(2, 6).toUpperCase()}` : undefined,
    };
    const payments = lsLoad<PaymentRecord[]>(LS.PAYMENTS, []);
    payments.push(p);
    lsSave(LS.PAYMENTS, payments);
    return p;
  }

  /**
   * Server payments are confirmed by the server after it checks with the
   * payment provider, never by the browser, so they stay pending here.
   */
  async confirmPayment(paymentId: string, txHashOrRef: string): Promise<PaymentRecord> {
    if (!paymentId.startsWith('pay_')) {
      return { id: paymentId, userId: '', courseId: '', method: 'fiat_paystack', amount: 0, status: 'pending', txHash: txHashOrRef, createdAt: new Date().toISOString() };
    }
    const payments = lsLoad<PaymentRecord[]>(LS.PAYMENTS, []);
    const p = payments.find(p => p.id === paymentId);
    if (p) {
      p.status = 'confirmed';
      p.txHash = txHashOrRef;
      lsSave(LS.PAYMENTS, payments);
      return new Promise(resolve => setTimeout(() => resolve(p!), 800));
    }
    return { id: paymentId, userId: '', courseId: '', method: 'fiat_paystack', amount: 0, status: 'pending', createdAt: '' };
  }

  // --- Enrollments ---

  async enrollCourse(userId: string, courseId: string): Promise<void> {
    const token = sessionToken();
    if (!isUUID(userId) || !token) return;
    try {
      await convex.mutation(convexApi.enrollments.enroll, { sessionToken: token, courseId: courseId as Id<'courses'> });
    } catch (e) {
      console.error('enrollCourse:', e);
    }
  }

  async isEnrolled(userId: string, courseId: string): Promise<boolean> {
    const token = sessionToken();
    if (!isUUID(userId) || !token) return false;
    try {
      const enrollment = await convex.query(convexApi.enrollments.getEnrollment, {
        sessionToken: token,
        courseId: courseId as Id<'courses'>,
      });
      return !!enrollment;
    } catch {
      return false;
    }
  }

  async getEnrollments(userId: string): Promise<Array<{ courseId: string; progress: number; course: Course | null }>> {
    if (!isUUID(userId)) return [];
    const token = sessionToken() || undefined;
    try {
      const enrollments = await convex.query(convexApi.enrollments.getForUser, { userId });
      return await Promise.all(
        enrollments.map(async e => {
          try {
            const course = await convex.query(convexApi.courses.getById, { id: e.courseId, sessionToken: token });
            return { courseId: e.courseId as string, progress: e.progress, course: course ? convexCourseToUI(course) : null };
          } catch {
            return { courseId: e.courseId as string, progress: e.progress, course: null };
          }
        }),
      );
    } catch {
      return [];
    }
  }

  // --- Certificates ---

  async getCertificates(userId: string): Promise<CertificateNFT[]> {
    if (isUUID(userId)) {
      try {
        const data = await convex.query(convexApi.certificates.getForUser, { userId });
        return data.map(convexCertToUI);
      } catch {
        return [];
      }
    }
    const certs = lsLoad<CertificateNFT[]>(LS.CERTS, []);
    return certs.filter(c => c.userId === userId);
  }

  async requestMint(userId: string, courseId: string, walletAddress: string): Promise<CertificateNFT> {
    const token = sessionToken();
    if (isUUID(userId) && token) {
      try {
        const existing = await convex.query(convexApi.certificates.getForUserCourse, {
          userId,
          courseId: courseId as Id<'courses'>,
        });
        if (existing) {
          await convex.mutation(convexApi.certificates.startMinting, {
            sessionToken: token,
            certificateId: existing._id,
            walletAddress,
          });
          return convexCertToUI({ ...existing, status: 'minting', walletAddress });
        }
      } catch (e) {
        console.error('requestMint:', e);
      }
    }
    // Demo fallback for accounts without a server record.
    const cert: CertificateNFT = {
      id: `cert_${Math.random().toString(36).substr(2, 9)}`,
      userId, courseId, walletAddress, status: 'minting',
    };
    const certs = lsLoad<CertificateNFT[]>(LS.CERTS, []);
    certs.push(cert);
    lsSave(LS.CERTS, certs);
    setTimeout(() => {
      const idx = certs.findIndex(c => c.id === cert.id);
      if (idx >= 0) {
        certs[idx].status = 'minted';
        certs[idx].tokenId = Math.floor(Math.random() * 100000).toString();
        certs[idx].txHash = `0x${Math.random().toString(16).substr(2, 64)}`;
        certs[idx].issuedAt = new Date().toISOString();
        lsSave(LS.CERTS, certs);
      }
    }, 5000);
    return cert;
  }

  // --- Assignments ---

  async getAssignment(courseId: string): Promise<{ id: string; title: string; description: string; dueDate: string | null } | null> {
    try {
      const assignments = await convex.query(convexApi.submissions.listAssignmentsByCourse, {
        courseId: courseId as Id<'courses'>,
      });
      if (!assignments.length) return null;
      const a = assignments[0];
      return {
        id: a._id as string,
        title: a.title,
        description: a.description,
        dueDate: a.dueDate ? new Date(a.dueDate).toISOString() : null,
      };
    } catch {
      return null;
    }
  }
}

export const api = new BackendService();
