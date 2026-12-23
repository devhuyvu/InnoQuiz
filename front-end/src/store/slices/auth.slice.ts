import type { PayloadAction } from "@reduxjs/toolkit";
import { createSlice } from "@reduxjs/toolkit";
import type { User } from "../../types/auth.interface";

const getSavedUser = (): User | null => {
  try {
    if (!localStorage.getItem("accessToken") && !localStorage.getItem("token")) return null;
    const saved = localStorage.getItem("user");
    if (!saved) return null;
    const user: User = JSON.parse(saved);
    if (typeof user?.id !== "string" || !user.id || !["ADMIN", "TEACHER", "STUDENT", "USER"].includes(user.role)) {
      return null;
    }
    return user;
  } catch {
    return null;
  }
};

const initialUser = getSavedUser();

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
}

const initialState: AuthState = {
  user: initialUser,
  isAuthenticated: !!initialUser,
};

const authSlice = createSlice({
  name: "auth",

  initialState,

  reducers: {
    setUser: (state, action: PayloadAction<User>) => {
      state.user = action.payload;
      state.isAuthenticated = true;
      localStorage.setItem("user", JSON.stringify(action.payload));
    },

    clearUser: (state) => {
      state.user = null;
      state.isAuthenticated = false;
      localStorage.removeItem("accessToken");
      localStorage.removeItem("token");
      localStorage.removeItem("refreshToken");
      localStorage.removeItem("user");
      localStorage.removeItem("profile");
    },
  },
});

export const { setUser, clearUser } = authSlice.actions;

export default authSlice.reducer;
