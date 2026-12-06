import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { verifyGoogleToken } from '../utils/google.js';

// Helper to generate the JWT Session Token
const createSessionToken = (user) => {
  return jwt.sign(
    { userId: user._id.toString() },
    process.env.SESSION_SECRET,
    { expiresIn: '7d' } // Fixed: Wrapped 7d in quotes
  );
};

export const googleLogin = async (req, res) => {
  try {
    const { credential } = req.body;
    if (!credential) {
      return res.status(400).json({ message: 'Google credential is required' });
    }

    const payload = await verifyGoogleToken(credential);
    const { 
      sub: googleId, 
      email, 
      name, 
      picture, 
      email_verified: emailVerified 
    } = payload;

    if (!googleId || !email || !name) {
      return res.status(400).json({ message: 'Required Google profile information is missing' });
    }

    if (!emailVerified) {
      return res.status(401).json({ message: 'Google email is not verified' });
    }

    let user = await User.findOne({ googleId });

    if (!user) {
      user = await User.create({
        googleId,
        email,
        emailVerified: Boolean(emailVerified),
        name,
        avatar: picture || '',
        role: 'buyer', // Secure default role fallback
      });
    } else {
      if (user.accountStatus === 'suspended') {
        return res.status(403).json({ message: 'This account has been suspended' });
      }
      // Keep user profile up-to-date with Google adjustments while preserving roles
      user.name = name;
      user.avatar = picture || user.avatar;
      user.email = email;
      user.emailVerified = Boolean(emailVerified);
      await user.save();
    }

    const sessionToken = createSessionToken(user);
    const isProduction = process.env.NODE_ENV === 'production';

    res.cookie('session', sessionToken, {
      httpOnly: true,
      secure: isProduction, // Must be true if sameSite is 'none'
      sameSite: isProduction ? 'none' : 'lax', 
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days in milliseconds
    });

    return res.status(200).json({
      message: 'Google authentication successful',
      user: {
        id: user._id,
        _id: user._id,
        email: user.email,
        name: user.name,
        avatar: user.avatar,
        role: user.role,
        shopName: user.shopName,
        sellerApplication: user.sellerApplication,
        followedVendors: user.followedVendors,
      },
    });
  } catch (error) {
    console.error('Google login error:', error);
    return res.status(401).json({ message: 'Google authentication failed' });
  }
};

export const getCurrentUser = async (req, res) => {
  return res.status(200).json({
    user: req.user,
  });
};

export const logout = async (req, res) => {
  const isProduction = process.env.NODE_ENV === 'production';
  
  res.clearCookie('session', {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? 'none' : 'lax',
  });
  
  return res.status(200).json({ message: 'Logged out successfully' });
};

export const mockLogin = async (req, res) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(403).json({ message: 'Forbidden' });
  }

  try {
    const { role = 'buyer' } = req.body;
    if (role === 'admin') {
      return res.status(403).json({ message: 'Mock login cannot grant administrator privileges' });
    }
    if (!["buyer", "seller"].includes(role)) return res.status(400).json({ message: "Invalid mock role" });
    let user = await User.findOne({ email: `mock${role}@example.com` });
    if (!user) {
      user = await User.create({
        googleId: `mock_google_id_${role}`,
        email: `mock${role}@example.com`,
        emailVerified: true,
        name: `Mock ${role.charAt(0).toUpperCase() + role.slice(1)}`,
        avatar: '',
        role: role,
        sellerApplication: role === 'seller' ? { status: 'approved', shopName: 'Mock Seller' } : { status: 'none' },
      });
    } else {
      if (user.accountStatus === 'suspended') {
        return res.status(403).json({ message: 'This account has been suspended' });
      }
      user.role = role;
      if (role === 'seller') {
        user.sellerApplication = {
          ...(user.sellerApplication?.toObject ? user.sellerApplication.toObject() : user.sellerApplication || {}),
          status: 'approved',
          shopName: user.shopName || 'Mock Seller',
        };
      }
      await user.save();
    }

    const sessionToken = createSessionToken(user);

    res.cookie('session', sessionToken, {
      httpOnly: true,
      secure: false,
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    return res.status(200).json({
      message: 'Mock login successful',
      user: {
        id: user._id,
        _id: user._id,
        email: user.email,
        name: user.name,
        avatar: user.avatar,
        role: user.role,
        shopName: user.shopName,
        sellerApplication: user.sellerApplication,
        followedVendors: user.followedVendors,
      },
    });
  } catch (error) {
    console.error('Mock login error:', error);
    return res.status(500).json({ message: 'Mock login failed' });
  }
};
