import { prisma } from "../config/DB.js";
import ApiError from "../utils/ApiError.js";

export const getUserById = async (id, actor) => {
    if (actor.role !== "ADMIN" && actor.id !== id) {
        throw new ApiError(403, "Bạn chỉ được đọc hồ sơ của mình.");
    }
    return await prisma.user.findUnique({
        where: { id },
        select: {
            id: true,
            email: true,
            name: true,
            avatar: true,
            role: true,
            createdAt: true
        }
    })
}
