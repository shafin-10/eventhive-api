export interface IUser{
    name : string;
    email : string;
    password : string;
    role?: "attendee" | "organizer";
}

export interface ILoginUser{
    email : string;
    password : string;
}