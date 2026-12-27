import type { Project } from '../../shared/domain.ts'

export interface ProjectStore {
  readonly storage: 'sqlite' | 'postgresql'
  list(owner: string): Promise<Pick<Project, 'id' | 'title'>[]>
  recover(owner: string, buildId: string): Promise<Project | undefined>
  load(
    owner: string,
    id: string,
  ): Promise<{ project: Project; snapshot: string } | undefined>
  save(owner: string, project: Project, snapshot?: string): Promise<boolean>
  reserveQuota(
    owner: string,
    size: number,
    limits: { daily: number; user: number },
  ): Promise<boolean>
  close(): Promise<void>
}

export class StoreUnavailable extends Error {}
