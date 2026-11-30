import type { Request, Response } from "express";

type TResposne <T> = {
    statusCode : number,
    success : boolean,
    message : string,
    data? : T,
    error? : any
}
const sendResponse = <T>(res : Response, data : TResposne<T>) => {
    res.status(data.statusCode).json({
        success : data.success,
        message : data.message,
        data : data.data,
        error : data.error
    })
}

export default sendResponse;