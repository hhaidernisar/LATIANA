/**
 * Analytics calculation utilities for Hunter.io Pro
 */

import { HunterResult } from './exports';

export interface DepartmentStats {
    department: string;
    count: number;
    percentage: number;
}

export interface DomainStats {
    domain: string;
    emailCount: number;
    executiveCount: number;
}

export interface SeniorityStats {
    seniority: string;
    count: number;
    percentage: number;
}

/**
 * Calculate department distribution
 */
export function calculateDepartmentDistribution(results: HunterResult[]): DepartmentStats[] {
    const departmentCounts: Record<string, number> = {};

    results.forEach(result => {
        const dept = result.department || 'Unknown';
        departmentCounts[dept] = (departmentCounts[dept] || 0) + 1;
    });

    const total = results.length;

    return Object.entries(departmentCounts)
        .map(([department, count]) => ({
            department,
            count,
            percentage: Math.round((count / total) * 100)
        }))
        .sort((a, b) => b.count - a.count);
}

/**
 * Calculate top domains by email count
 */
export function calculateTopDomains(results: HunterResult[], limit: number = 10): DomainStats[] {
    const domainCounts: Record<string, { total: number; executives: number }> = {};

    results.forEach(result => {
        if (!domainCounts[result.domain]) {
            domainCounts[result.domain] = { total: 0, executives: 0 };
        }
        domainCounts[result.domain].total++;
        if (result.isExecutive) {
            domainCounts[result.domain].executives++;
        }
    });

    return Object.entries(domainCounts)
        .map(([domain, counts]) => ({
            domain,
            emailCount: counts.total,
            executiveCount: counts.executives
        }))
        .sort((a, b) => b.emailCount - a.emailCount)
        .slice(0, limit);
}

/**
 * Calculate seniority distribution
 */
export function calculateSeniorityDistribution(results: HunterResult[]): SeniorityStats[] {
    const seniorityCounts: Record<string, number> = {};

    results.forEach(result => {
        const seniority = result.seniority || 'Unknown';
        seniorityCounts[seniority] = (seniorityCounts[seniority] || 0) + 1;
    });

    const total = results.length;

    return Object.entries(seniorityCounts)
        .map(([seniority, count]) => ({
            seniority,
            count,
            percentage: Math.round((count / total) * 100)
        }))
        .sort((a, b) => b.count - a.count);
}

/**
 * Calculate overall success rate
 */
export function calculateSuccessRate(
    processedCount: number,
    totalUrls: number,
    emailsFound: number
): number {
    if (totalUrls === 0) return 0;
    const completionRate = (processedCount / totalUrls) * 100;
    const emailRate = processedCount > 0 ? (emailsFound / processedCount) * 100 : 0;

    // Weighted average: 60% completion, 40% email discovery
    return Math.round((completionRate * 0.6) + (emailRate * 0.4));
}

/**
 * Calculate confidence score distribution
 */
export function calculateConfidenceDistribution(results: HunterResult[]): {
    high: number; // 90%+
    medium: number; // 70-89%
    low: number; // <70%
} {
    const distribution = { high: 0, medium: 0, low: 0 };

    results.forEach(result => {
        const confidence = result.confidence || 0;
        if (confidence >= 90) distribution.high++;
        else if (confidence >= 70) distribution.medium++;
        else distribution.low++;
    });

    return distribution;
}

/**
 * Get analytics summary
 */
export function getAnalyticsSummary(results: HunterResult[], processedCount: number, totalUrls: number) {
    return {
        totalEmails: results.length,
        executiveCount: results.filter(r => r.isExecutive).length,
        successRate: calculateSuccessRate(processedCount, totalUrls, results.length),
        avgConfidence: results.length > 0
            ? Math.round(results.reduce((sum, r) => sum + (r.confidence || 0), 0) / results.length)
            : 0,
        topDepartments: calculateDepartmentDistribution(results).slice(0, 5),
        topDomains: calculateTopDomains(results, 5),
        confidenceDistribution: calculateConfidenceDistribution(results)
    };
}
