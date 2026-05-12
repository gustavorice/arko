import { TenantsService } from './tenants.service';
export declare class TenantsController {
    private readonly tenantsService;
    constructor(tenantsService: TenantsService);
    create(body: {
        cnpj: string;
        companyName: string;
    }): Promise<any>;
    findAll(): Promise<any>;
}
