export interface UserResponseDto {
  id: string;
  email: string;
  createdAt: string;
}

export namespace UserResponseDto {
  export function from(user: {
    id: string;
    email: string;
    createdAt: Date;
  }): UserResponseDto {
    return {
      id: user.id,
      email: user.email,
      createdAt: user.createdAt.toISOString(),
    };
  }
}
