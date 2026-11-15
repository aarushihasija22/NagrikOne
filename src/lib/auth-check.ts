import { NextRequest } from 'next/server';
import { getServiceSupabase } from './supabase';

export interface AuthCheckResult {
  authorized: boolean;
  status: number;
  error?: string;
  user?: {
    id: string;
    email?: string;
  };
  profile?: {
    id: string;
    role: string;
    name: string;
    ward_id?: string;
    email?: string;
  };
}

export async function verifyStaffAuth(req: NextRequest): Promise<AuthCheckResult> {
  const authHeader = req.headers.get('authorization');
  let token = '';

  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    token = authHeader.substring(7).trim();
  }

  // Fallback to cookies if token not in authorization header
  if (!token) {
    const cookieToken =
      req.cookies.get('sb-access-token')?.value ||
      req.cookies.get('supabase-auth-token')?.value ||
      req.cookies.get('sb-kfztydypvwqxgumqmpkn-auth-token')?.value;
    if (cookieToken) {
      try {
        if (cookieToken.startsWith('[') || cookieToken.startsWith('{')) {
          const parsed = JSON.parse(cookieToken);
          token = Array.isArray(parsed) ? parsed[0] : parsed.access_token;
        } else {
          token = cookieToken;
        }
      } catch {
        token = cookieToken;
      }
    }
  }

  if (!token) {
    return {
      authorized: false,
      status: 401,
      error: 'Authentication required. Missing Bearer session token in Authorization header.',
    };
  }

  const supabase = getServiceSupabase();

  // Validate token via Supabase Auth
  const { data: userData, error: userErr } = await supabase.auth.getUser(token);
  if (userErr || !userData?.user) {
    return {
      authorized: false,
      status: 401,
      error: 'Invalid or expired session token: ' + (userErr?.message || 'User not found'),
    };
  }

  const user = userData.user;

  // Retrieve user profile to verify role
  const { data: profile, error: profErr } = await supabase
    .from('profiles')
    .select('id, role, name, ward_id, email')
    .eq('id', user.id)
    .single();

  if (profErr || !profile) {
    // If profile is missing but user metadata has role, fallback or reject
    const metaRole = user.user_metadata?.role;
    if (metaRole && ['officer', 'dept_head', 'admin'].includes(metaRole)) {
      return {
        authorized: true,
        status: 200,
        user: { id: user.id, email: user.email },
        profile: {
          id: user.id,
          role: metaRole,
          name: user.user_metadata?.name || 'Staff Officer',
          email: user.email,
        },
      };
    }
    return {
      authorized: false,
      status: 403,
      error: 'Profile not found. Cannot verify staff credentials.',
    };
  }

  const allowedRoles = ['officer', 'dept_head', 'admin'];
  if (!allowedRoles.includes(profile.role)) {
    return {
      authorized: false,
      status: 403,
      error: `Forbidden: User role "${profile.role}" is not permitted to perform municipal officer operations. Required roles: ${allowedRoles.join(', ')}.`,
      user: { id: user.id, email: user.email },
      profile,
    };
  }

  return {
    authorized: true,
    status: 200,
    user: { id: user.id, email: user.email },
    profile,
  };
}
