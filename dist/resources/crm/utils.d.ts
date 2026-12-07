import { IDataObject, IExecuteFunctions } from "n8n-workflow";
export declare function csv(value: unknown): string[];
export declare function parseJson(context: IExecuteFunctions, value: unknown, field: string, i: number): IDataObject | IDataObject[] | undefined;
export declare function unwrap(context: IExecuteFunctions, response: unknown, i: number): IDataObject | IDataObject[];
export declare function crmRequest(context: IExecuteFunctions, i: number, method: "GET" | "POST" | "PUT" | "DELETE", path: string, opts?: {
    qs?: IDataObject;
    body?: IDataObject;
}): Promise<IDataObject | IDataObject[]>;
//# sourceMappingURL=utils.d.ts.map