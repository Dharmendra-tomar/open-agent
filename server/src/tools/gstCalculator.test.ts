import { describe, expect, it } from 'vitest';
import gstCalculator from './gstCalculator.js';

describe('gst_calculator', () => {
    describe('GST addition', () => {
        it('should add 18% GST to ₹1,000', async () => {
            const result = await gstCalculator.invoke({
                amount: 1000,
                mode: 'add',
                sameState: true,
                ratePercent: 18,
            });

            expect(result).toEqual({
                basePrice: 1000,
                gstAmount: 180,
                cgst: 90,
                sgst: 90,
                totalAmount: 1180,
            });
        });

        it('should calculate IGST for an inter-state transaction', async () => {
            const result = await gstCalculator.invoke({
                amount: 1000,
                mode: 'add',
                sameState: false,
                ratePercent: 18,
            });

            expect(result).toEqual({
                basePrice: 1000,
                gstAmount: 180,
                igst: 180,
                totalAmount: 1180,
            });

            expect(result).not.toHaveProperty('cgst');
            expect(result).not.toHaveProperty('sgst');
        });
    });

    describe('GST removal', () => {
        it('should remove 18% GST from ₹1,180', async () => {
            const result = await gstCalculator.invoke({
                amount: 1180,
                mode: 'remove',
                sameState: true,
                ratePercent: 18,
            });

            expect(result).toEqual({
                basePrice: 1000,
                gstAmount: 180,
                cgst: 90,
                sgst: 90,
                totalAmount: 1180,
            });
        });

        it('should extract IGST from an inter-state amount', async () => {
            const result = await gstCalculator.invoke({
                amount: 1180,
                mode: 'remove',
                sameState: false,
                ratePercent: 18,
            });

            expect(result).toEqual({
                basePrice: 1000,
                gstAmount: 180,
                igst: 180,
                totalAmount: 1180,
            });
        });
    });

    describe('GST breakdown', () => {
        it('should default sameState to true', async () => {
            const result = await gstCalculator.invoke({
                amount: 1000,
                mode: 'add',
                ratePercent: 18,
            });

            expect(result).toHaveProperty('cgst', 90);
            expect(result).toHaveProperty('sgst', 90);
            expect(result).not.toHaveProperty('igst');
        });

        it('should preserve an odd paise GST amount during splitting', async () => {
            const result = await gstCalculator.invoke({
                amount: 0.05,
                mode: 'add',
                sameState: true,
                ratePercent: 10,
            });

            expect(result).toEqual({
                basePrice: 0.05,
                gstAmount: 0.01,
                cgst: 0.01,
                sgst: 0,
                totalAmount: 0.06,
            });

            if ('cgst' in result && 'sgst' in result) {
                expect(
                    Math.round((result.cgst + result.sgst) * 100)
                ).toBe(Math.round(result.gstAmount * 100));
            }
        });

        it('should return only IGST for inter-state transactions', async () => {
            const result = await gstCalculator.invoke({
                amount: 500,
                mode: 'add',
                sameState: false,
                ratePercent: 12,
            });

            expect(result).toHaveProperty('igst', 60);
            expect(result).not.toHaveProperty('cgst');
            expect(result).not.toHaveProperty('sgst');
        });
    });

    describe('GST rate boundaries', () => {
        it('should handle 0% GST', async () => {
            const result = await gstCalculator.invoke({
                amount: 1000,
                mode: 'add',
                sameState: true,
                ratePercent: 0,
            });

            expect(result).toEqual({
                basePrice: 1000,
                gstAmount: 0,
                cgst: 0,
                sgst: 0,
                totalAmount: 1000,
            });
        });

        it('should handle 100% GST', async () => {
            const result = await gstCalculator.invoke({
                amount: 100,
                mode: 'add',
                sameState: true,
                ratePercent: 100,
            });

            expect(result).toEqual({
                basePrice: 100,
                gstAmount: 100,
                cgst: 50,
                sgst: 50,
                totalAmount: 200,
            });
        });

        it('should correctly remove 100% GST', async () => {
            const result = await gstCalculator.invoke({
                amount: 200,
                mode: 'remove',
                sameState: false,
                ratePercent: 100,
            });

            expect(result).toEqual({
                basePrice: 100,
                gstAmount: 100,
                igst: 100,
                totalAmount: 200,
            });
        });
    });

    describe('Financial invariants', () => {
        it.each([
            { amount: 1000, ratePercent: 5 },
            { amount: 2500, ratePercent: 12 },
            { amount: 1000, ratePercent: 18 },
            { amount: 5000, ratePercent: 28 },
        ])(
            'should maintain basePrice + gstAmount = totalAmount when adding GST',
            async ({ amount, ratePercent }) => {
                const result = await gstCalculator.invoke({
                    amount,
                    mode: 'add',
                    sameState: true,
                    ratePercent,
                });

                expect(
                    Math.round((result.basePrice + result.gstAmount) * 100)
                ).toBe(Math.round(result.totalAmount * 100));
            }
        );

        it.each([
            { amount: 1050, ratePercent: 5 },
            { amount: 1120, ratePercent: 12 },
            { amount: 1180, ratePercent: 18 },
            { amount: 1280, ratePercent: 28 },
        ])(
            'should maintain basePrice + gstAmount = totalAmount when removing GST',
            async ({ amount, ratePercent }) => {
                const result = await gstCalculator.invoke({
                    amount,
                    mode: 'remove',
                    sameState: true,
                    ratePercent,
                });

                expect(
                    Math.round((result.basePrice + result.gstAmount) * 100)
                ).toBe(Math.round(result.totalAmount * 100));
            }
        );

        it('should ensure CGST + SGST equals total GST', async () => {
            const result = await gstCalculator.invoke({
                amount: 1000,
                mode: 'add',
                sameState: true,
                ratePercent: 18,
            });

            expect('cgst' in result).toBe(true);

            if ('cgst' in result && 'sgst' in result) {
                expect(
                    Math.round((result.cgst + result.sgst) * 100)
                ).toBe(Math.round(result.gstAmount * 100));
            }
        });

        it('should ensure IGST equals total GST', async () => {
            const result = await gstCalculator.invoke({
                amount: 1000,
                mode: 'add',
                sameState: false,
                ratePercent: 18,
            });

            expect('igst' in result).toBe(true);

            if ('igst' in result) {
                expect(result.igst).toBe(result.gstAmount);
            }
        });
    });

    describe('Input validation', () => {
        const invokeInvalid = (input: unknown) =>
            gstCalculator.invoke(input as never);

        it('should reject zero amount', async () => {
            await expect(
                invokeInvalid({
                    amount: 0,
                    mode: 'add',
                    ratePercent: 18,
                })
            ).rejects.toThrow();
        });

        it('should reject negative amount', async () => {
            await expect(
                invokeInvalid({
                    amount: -100,
                    mode: 'add',
                    ratePercent: 18,
                })
            ).rejects.toThrow();
        });

        it('should reject amount exceeding ₹1 billion', async () => {
            await expect(
                invokeInvalid({
                    amount: 1_000_000_001,
                    mode: 'add',
                    ratePercent: 18,
                })
            ).rejects.toThrow();
        });

        it('should reject negative GST rates', async () => {
            await expect(
                invokeInvalid({
                    amount: 1000,
                    mode: 'add',
                    ratePercent: -1,
                })
            ).rejects.toThrow();
        });

        it('should reject GST rates exceeding 100%', async () => {
            await expect(
                invokeInvalid({
                    amount: 1000,
                    mode: 'add',
                    ratePercent: 101,
                })
            ).rejects.toThrow();
        });

        it('should reject invalid calculation modes', async () => {
            await expect(
                invokeInvalid({
                    amount: 1000,
                    mode: 'invalid',
                    ratePercent: 18,
                })
            ).rejects.toThrow();
        });

        it('should reject non-boolean sameState', async () => {
            await expect(
                invokeInvalid({
                    amount: 1000,
                    mode: 'add',
                    sameState: 'yes',
                    ratePercent: 18,
                })
            ).rejects.toThrow();
        });

        it('should reject infinite amounts', async () => {
            await expect(
                invokeInvalid({
                    amount: Infinity,
                    mode: 'add',
                    ratePercent: 18,
                })
            ).rejects.toThrow();
        });

        it('should reject NaN amounts', async () => {
            await expect(
                invokeInvalid({
                    amount: NaN,
                    mode: 'add',
                    ratePercent: 18,
                })
            ).rejects.toThrow();
        });
    });
});
